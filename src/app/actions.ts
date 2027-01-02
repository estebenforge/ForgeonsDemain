"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { canReadProgram, currentUserId, requireEditor, requireOwner } from "@/lib/auth/guards";
import { newProgram } from "@/lib/factories";
import { findNode } from "@/lib/db/tree-ops";
import { cloneBloc, cloneChapter, cloneIntention, cloneMeasure } from "@/lib/fork";
import type { ForkSource } from "@/lib/fork";
import { ANTI_SPAM_QUOTAS, checkRateLimit } from "@/lib/rate-limit";

// Crée un nouveau programme dont l'utilisateur connecté devient propriétaire,
// puis ouvre l'éditeur. Un compte non certifié peut créer et éditer SON
// programme (les droits dépendent du rôle, pas du badge).
export async function createProgramAction() {
  const uid = await currentUserId();
  if (!uid) redirect("/connexion?next=/decouvrir");

  const rl = checkRateLimit(
    `prog-create:${uid}`,
    ANTI_SPAM_QUOTAS.programCreate.max,
    ANTI_SPAM_QUOTAS.programCreate.windowMs,
  );
  if (!rl.allowed) {
    throw new Error(
      `Limite atteinte (${ANTI_SPAM_QUOTAS.programCreate.max} créations de programme/heure). Réessayez dans ${Math.ceil(rl.retryAfterSeconds / 60)} min.`,
    );
  }

  const program = newProgram();
  await getStore().createProgram(program, uid);
  revalidatePath("/decouvrir");
  redirect(`/editeur/${program.id}`);
}

// Supprime définitivement un programme. Réservé au PROPRIÉTAIRE (requireOwner) :
// « le propriétaire engage le programme ». Supprime aussi les lignes liées.
export async function deleteProgramAction(input: { programId: string; slug: string }) {
  await requireOwner(input.programId);
  await getStore().deleteProgram(input.programId);
  revalidatePath("/decouvrir");
  revalidatePath(`/programme/${input.slug}`);
  redirect("/decouvrir");
}

// Fork d'un sous-arbre : copie indépendante (snapshot) d'une mesure, d'une
// intention (avec ses mesures), d'un chapitre ou d'un bloc entier dans un
// programme que l'on peut éditer. On ne dépend pas de Git : on attache un
// pointeur de provenance (copied_from) sur le nœud racine copié, et on
// incrémente un compteur de réutilisation (`reuses`) sur la source.
//
// `targetParentId` = le conteneur d'accueil, du niveau juste au-dessus :
//   - mesure   → id de l'intention cible
//   - intention→ id du chapitre cible
//   - chapitre → id du bloc cible
//   - bloc     → non requis (ajouté à la racine du programme)
export async function forkSubtreeAction(input: {
  sourceSlug: string;
  nodeId: string;
  targetProgramId: string;
  targetParentId?: string;
}) {
  await requireEditor(input.targetProgramId);
  const store = getStore();

  const source = await store.getProgramBySlug(input.sourceSlug);
  if (!source) return;
  const sourceAccess = await canReadProgram(source);
  if (!sourceAccess.allowed) {
    throw new Error("Accès refusé : impossible de piocher dans un programme privé.");
  }
  const found = findNode(source.blocs, input.nodeId);
  if (!found) return;

  // La provenance est estampillée sur chaque nœud copié par les fonctions clone.
  const src: ForkSource = { slug: input.sourceSlug, programTitle: source.title };

  switch (found.kind) {
    case "measure": {
      if (!input.targetParentId) return;
      await store.addMeasure(input.targetProgramId, input.targetParentId, cloneMeasure(found.node, src));
      await store.updateMeasure(source.id, input.nodeId, {
        reuses: (found.node.reuses ?? 0) + 1,
      });
      break;
    }
    case "intention": {
      if (!input.targetParentId) return;
      await store.addIntention(input.targetProgramId, input.targetParentId, cloneIntention(found.node, src));
      await store.updateIntention(source.id, input.nodeId, {
        reuses: (found.node.reuses ?? 0) + 1,
      });
      break;
    }
    case "chapter": {
      if (!input.targetParentId) return;
      await store.addChapter(input.targetProgramId, input.targetParentId, cloneChapter(found.node, src));
      await store.updateChapter(source.id, input.nodeId, {
        reuses: (found.node.reuses ?? 0) + 1,
      });
      break;
    }
    case "bloc": {
      await store.addBloc(input.targetProgramId, cloneBloc(found.node, src));
      await store.updateBloc(source.id, input.nodeId, {
        reuses: (found.node.reuses ?? 0) + 1,
      });
      break;
    }
  }

  const target = await store.getProgramById(input.targetProgramId);
  revalidatePath(`/programme/${input.sourceSlug}`);
  if (target) revalidatePath(`/programme/${target.slug}`);
  redirect(`/editeur/${input.targetProgramId}`);
}

/** Étoile / retire une étoile sur un programme ou une mesure (persistant en base). */
export async function toggleStarAction(input: {
  slug: string;
  targetType: "program" | "measure";
  targetId: string;
}): Promise<{ ok: true; starred: boolean; count: number } | { ok: false; error: string }> {
  const uid = await currentUserId();
  if (!uid) return { ok: false, error: "Connectez-vous pour étoiler." };

  const store = getStore();
  const program = await store.getProgramBySlug(input.slug);
  if (!program) return { ok: false, error: "Programme introuvable." };

  const access = await canReadProgram(program);
  if (!access.allowed) return { ok: false, error: "Accès refusé." };

  if (input.targetType === "program" && input.targetId !== program.id) {
    return { ok: false, error: "Cible incohérente." };
  }
  if (input.targetType === "measure") {
    const exists = findNode(program.blocs, input.targetId);
    if (!exists || exists.kind !== "measure") {
      return { ok: false, error: "Mesure introuvable." };
    }
  }

  const res = await store.toggleStar(uid, input.targetType, input.targetId);
  revalidatePath(`/programme/${program.slug}`);
  revalidatePath(`/programme/${program.slug}/top-mesures`);
  revalidatePath("/decouvrir");
  return { ok: true, starred: res.starred, count: res.count };
}

/** Fork complet d'un programme entier (clone privé indépendant + crédit + compteur). */
export async function forkProgramAction(input: {
  sourceSlug: string;
  title?: string;
}): Promise<{ ok: false; error: string } | never> {
  const uid = await currentUserId();
  if (!uid) redirect(`/connexion?next=/programme/${encodeURIComponent(input.sourceSlug)}`);

  const rl = checkRateLimit(
    `prog-fork:${uid}`,
    ANTI_SPAM_QUOTAS.programFork.max,
    ANTI_SPAM_QUOTAS.programFork.windowMs,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Limite atteinte (${ANTI_SPAM_QUOTAS.programFork.max} forks/heure). Réessayez dans ${Math.ceil(rl.retryAfterSeconds / 60)} min.`,
    };
  }

  const store = getStore();
  const source = await store.getProgramBySlug(input.sourceSlug);
  if (!source) return { ok: false, error: "Programme source introuvable." };

  const access = await canReadProgram(source);
  if (!access.allowed) return { ok: false, error: "Impossible de forker un programme privé." };

  const forked = await store.forkProgram(source.id, uid, input.title);
  revalidatePath(`/programme/${source.slug}`);
  revalidatePath("/decouvrir");
  redirect(`/editeur/${forked.id}`);
}
