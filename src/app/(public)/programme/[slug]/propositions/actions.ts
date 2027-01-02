"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { canReadProgram, currentUserId, requireAuth, roleFor } from "@/lib/auth/guards";
import { applyPropositionPayload } from "@/lib/db/tree-ops";
import { nextVersion } from "@/lib/diff";
import { newIntention, newMeasure } from "@/lib/factories";
import { computePropositionDiff } from "@/lib/proposition-diff";
import { ANTI_SPAM_QUOTAS, checkRateLimit } from "@/lib/rate-limit";
import { propositionCreateInputSchema, voteValueSchema } from "@/lib/validation";
import { evaluateVoteStatus } from "@/lib/votes";
import type { PropositionKind, PropositionPayload, PropositionState, Role, VoteValue } from "@/types";

const ACTIVE_STATES: PropositionState[] = ["proposee", "en-revue", "en-vote"];
function canDecide(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur";
}
function canManage(role: Role | null): boolean {
  return (
    role === "proprietaire" ||
    role === "collaborateur" ||
    role === "referent" ||
    role === "moderateur"
  );
}

function revalidateAll(slug: string, id?: string) {
  revalidatePath(`/programme/${slug}`);
  revalidatePath(`/programme/${slug}/propositions`);
  revalidatePath(`/programme/${slug}/debats`);
  if (id) revalidatePath(`/programme/${slug}/propositions/${id}`);
  revalidatePath(`/programme/${slug}/top-mesures`);
  revalidatePath(`/programme/${slug}/versions`);
}

export async function createPropositionAction(input: {
  programId: string;
  slug: string;
  kind: PropositionKind;
  targetLabel?: string;
  avant?: string;
  apres?: string;
  impact?: string;
  sourceThreadId?: string;
  payload: PropositionPayload;
}) {
  const uid = await requireAuth();
  const parsed = propositionCreateInputSchema.safeParse(input);
  if (!parsed.success) {
    throw new Error(parsed.error.issues[0]?.message ?? "Proposition invalide.");
  }

  const store = getStore();
  const program = await store.getProgramById(parsed.data.programId);
  if (!program) throw new Error("Programme introuvable.");

  const access = await canReadProgram(program);
  if (!access.allowed) throw new Error("Accès refusé sur ce programme.");

  // Respect de la politique d'ouverture des propositions (membres uniquement vs ouvert à tous)
  if (
    program.governance?.propositionsPolicy === "membres_uniquement" &&
    !access.role
  ) {
    throw new Error("Les propositions sur ce programme sont réservées aux membres.");
  }

  // Quota anti-spam / anti-raid par compte
  const quota = access.role
    ? ANTI_SPAM_QUOTAS.propositionMember
    : ANTI_SPAM_QUOTAS.propositionPublic;
  const rl = checkRateLimit(`prop:${program.id}:${uid}`, quota.max, quota.windowMs);
  if (!rl.allowed) {
    throw new Error(
      `Limite anti-spam atteinte (${quota.max} propositions/heure). Réessayez dans ${Math.ceil(rl.retryAfterSeconds / 60)} min.`,
    );
  }

  // Construction d'un payload assaini côté serveur (IDs régénérés serveur, zéro champ caché)
  let safePayload: PropositionPayload;
  const p = parsed.data.payload;
  if (p.kind === "nouvelle-mesure") {
    const fresh = newMeasure();
    fresh.title = p.measure.title;
    fresh.body = p.measure.body;
    if (p.measure.costing) fresh.costing = p.measure.costing;
    safePayload = {
      kind: "nouvelle-mesure",
      intentionId: p.intentionId,
      measure: fresh,
      suggestKey: Boolean(p.suggestKey),
    };
  } else if (p.kind === "modifier-mesure") {
    safePayload = {
      kind: "modifier-mesure",
      measureId: p.measureId,
      patch: {
        ...(p.patch.title !== undefined ? { title: p.patch.title } : {}),
        ...(p.patch.body !== undefined ? { body: p.patch.body } : {}),
        ...(p.patch.costing !== undefined ? { costing: p.patch.costing } : {}),
      },
    };
  } else if (p.kind === "nouvelle-intention") {
    const fresh = newIntention();
    fresh.title = p.intention.title;
    fresh.sens = p.intention.sens;
    safePayload = {
      kind: "nouvelle-intention",
      chapterId: p.chapterId,
      intention: fresh,
    };
  } else {
    safePayload = {
      kind: "modifier-sens",
      intentionId: p.intentionId,
      sens: p.sens,
    };
  }

  // Diff et libellé calculés STRICTEMENT côté serveur (empêche tout spoofing client)
  const serverDiff = computePropositionDiff(program, safePayload);

  const created = await store.createProposition({
    id: `prop-${randomUUID().slice(0, 12)}`,
    programId: program.id,
    kind: safePayload.kind,
    targetLabel: serverDiff.targetLabel.slice(0, 300),
    authorId: uid,
    state: "proposee",
    createdLabel: "à l'instant",
    avant: serverDiff.avant?.slice(0, 5000),
    apres: serverDiff.apres?.slice(0, 5000),
    impact: parsed.data.impact?.slice(0, 500),
    attestations: { atteste: 0, conteste: 0 },
    stars: 0,
    payload: safePayload,
  });

  // Lien bidirectionnel si convertie depuis un fil de débat
  if (parsed.data.sourceThreadId) {
    const thread = await store.getThread(parsed.data.sourceThreadId);
    if (thread && thread.programId === program.id && !thread.convertedPropositionId) {
      await store.updateThread(thread.id, { convertedPropositionId: created.id });
    }
  }

  // Notifier le propriétaire (si différent de l'auteur)
  if (program.ownerId !== uid) {
    await store.createNotification({
      userId: program.ownerId,
      actorId: uid,
      programId: program.id,
      type: "proposition_creee",
      title: `Nouvelle proposition #${created.number} sur « ${program.title} »`,
      body: serverDiff.targetLabel,
      linkUrl: `/programme/${program.slug}/propositions/${created.id}`,
    });
  }

  revalidateAll(program.slug);
  redirect(`/programme/${program.slug}/propositions/${created.id}`);
}

/** Met une proposition au vote — modérateur, référent, collaborateur, propriétaire. */
export async function putToVoteAction(input: { id: string; slug: string }) {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop || !ACTIVE_STATES.includes(prop.state)) return;

  const role = await roleFor(prop.programId);
  if (!canManage(role)) throw new Error("Droits insuffisants.");

  const program = await store.getProgramById(prop.programId);
  const durationDays = program?.governance?.voteDurationDays;
  const voteClosesAt =
    durationDays && durationDays > 0
      ? new Date(Date.now() + durationDays * 24 * 60 * 60 * 1000).toISOString()
      : null;

  await store.updatePropositionState(input.id, "en-vote", { voteClosesAt });
  revalidateAll(program?.slug ?? input.slug, input.id);
}

/** Accepte et applique une proposition (crée automatiquement une nouvelle révision). */
export async function acceptPropositionAction(input: { id: string; slug: string }) {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop || !ACTIVE_STATES.includes(prop.state)) return;

  const role = await roleFor(prop.programId);
  if (!canDecide(role)) {
    throw new Error("Droits insuffisants : collaborateur ou propriétaire requis.");
  }

  const program = await store.getProgramById(prop.programId);
  if (program && prop.payload) {
    // Vérifie que le nœud cible existe toujours avant d'adopter
    computePropositionDiff(program, prop.payload);
  }

  // Transition atomique active → acceptée : empêche toute double adoption concurrente
  const claimed = await store.tryTransitionPropositionState(
    input.id,
    ACTIVE_STATES,
    "acceptee",
    { decidedById: uid },
  );
  if (!claimed) return;

  if (program && prop.payload) {
    const blocs = applyPropositionPayload(program.blocs, prop.payload);
    await store.replaceBlocs(prop.programId, blocs);
    const versionLabel = nextVersion(program.version, 0.01);
    await store.commitVersion({
      id: randomUUID(),
      programId: program.id,
      version: versionLabel,
      blocs,
      avantPropos: program.avantPropos,
      macroBudget: program.macroBudget,
      message: `Adoption de la proposition #${prop.number} : ${prop.targetLabel}`,
      createdBy: uid,
      createdAt: new Date().toISOString(),
    });
  }
  await store.ensureMembership(prop.programId, prop.authorId, "contributeur");

  if (prop.authorId !== uid && program) {
    await store.createNotification({
      userId: prop.authorId,
      actorId: uid,
      programId: program.id,
      type: "proposition_adoptee",
      title: `Votre proposition #${prop.number} a été adoptée !`,
      body: prop.targetLabel,
      linkUrl: `/programme/${program.slug}/propositions/${prop.id}`,
    });
  }

  revalidateAll(program?.slug ?? input.slug, input.id);
}

/** Refuse une proposition — collaborateur ou propriétaire (motif optionnel). */
export async function refusePropositionAction(input: {
  id: string;
  slug: string;
  refusalReason?: string;
}) {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop || !ACTIVE_STATES.includes(prop.state)) return;

  const role = await roleFor(prop.programId);
  if (!canDecide(role)) {
    throw new Error("Droits insuffisants : collaborateur ou propriétaire requis.");
  }
  const program = await store.getProgramById(prop.programId);
  const reason = input.refusalReason?.trim().slice(0, 1000) || undefined;
  await store.updatePropositionState(input.id, "refusee", {
    decidedById: uid,
    refusalReason: reason,
  });

  if (prop.authorId !== uid && program) {
    await store.createNotification({
      userId: prop.authorId,
      actorId: uid,
      programId: program.id,
      type: "proposition_refusee",
      title: `Proposition #${prop.number} non retenue sur « ${program.title} »`,
      body: reason ?? prop.targetLabel,
      linkUrl: `/programme/${program.slug}/propositions/${prop.id}`,
    });
  }

  revalidateAll(program?.slug ?? input.slug, input.id);
}

export async function retirePropositionAction(input: { id: string; slug: string }) {
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop) return;
  if (!ACTIVE_STATES.includes(prop.state)) {
    throw new Error("Impossible de retirer une proposition déjà tranchée.");
  }
  const uid = await currentUserId();
  if (uid !== prop.authorId) {
    throw new Error("Seul l'auteur peut retirer sa proposition.");
  }
  const program = await store.getProgramById(prop.programId);
  await store.updatePropositionState(input.id, "retiree");
  revalidateAll(program?.slug ?? input.slug, input.id);
}

export async function castVoteAction(input: {
  propositionId: string;
  programId: string;
  slug: string;
  vote: VoteValue;
}): Promise<{ ok: true; oui: number; non: number; myVote: VoteValue } | { error: string }> {
  const uid = await currentUserId();
  if (!uid) return { error: "Connexion requise." };

  const parsedVote = voteValueSchema.safeParse(input.vote);
  if (!parsedVote.success) return { error: "Vote invalide." };

  const store = getStore();
  const prop = await store.getProposition(input.propositionId);
  if (!prop) return { error: "Proposition introuvable." };
  if (prop.state !== "en-vote") {
    return { error: "Cette proposition n'est pas en phase de vote." };
  }

  // Autorisation vérifiée STRICTEMENT sur prop.programId (anti-IDOR)
  const role = await roleFor(prop.programId);
  if (!role) return { error: "Vous devez être membre du programme pour voter." };

  const program = await store.getProgramById(prop.programId);
  const beforeVotes = await store.listVotes(prop.id);
  const beforeEval = evaluateVoteStatus(
    beforeVotes,
    program?.governance,
    prop.voteClosesAt,
  );
  if (beforeEval.expired) {
    return { error: "La période de vote de cette proposition est terminée." };
  }

  await store.castVote(prop.id, uid, parsedVote.data);

  const votes = await store.listVotes(prop.id);
  const afterEval = evaluateVoteStatus(votes, program?.governance, prop.voteClosesAt);

  // Notifier le propriétaire si le seuil vient tout juste d'être franchi (pas de fusion auto !)
  if (!beforeEval.thresholdMet && afterEval.thresholdMet && program && program.ownerId !== uid) {
    await store.createNotification({
      userId: program.ownerId,
      actorId: uid,
      programId: program.id,
      type: "proposition_seuil_atteint",
      title: `Seuil de vote atteint pour la proposition #${prop.number}`,
      body: `${afterEval.summaryLabel} — prête pour décision humaine.`,
      linkUrl: `/programme/${program.slug}/propositions/${prop.id}`,
    });
  }

  revalidateAll(program?.slug ?? input.slug, prop.id);
  return { ok: true, oui: afterEval.oui, non: afterEval.non, myVote: parsedVote.data };
}
