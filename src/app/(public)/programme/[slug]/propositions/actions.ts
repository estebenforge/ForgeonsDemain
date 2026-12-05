"use server";

import { randomUUID } from "node:crypto";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { canReadProgram, currentUserId, requireAuth, roleFor } from "@/lib/auth/guards";
import { applyPropositionPayload } from "@/lib/db/tree-ops";
import { nextVersion } from "@/lib/diff";
import { voteValueSchema } from "@/lib/validation";
import type { PropositionKind, PropositionPayload, PropositionState, Role, VoteValue } from "@/types";

const ACTIVE_STATES: PropositionState[] = ["proposee", "en-revue", "en-vote"];
function canDecide(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur";
}
function canManage(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur" || role === "moderateur";
}

function revalidateAll(slug: string, id?: string) {
  revalidatePath(`/programme/${slug}`);
  revalidatePath(`/programme/${slug}/propositions`);
  if (id) revalidatePath(`/programme/${slug}/propositions/${id}`);
  revalidatePath(`/programme/${slug}/top-mesures`);
  revalidatePath(`/programme/${slug}/versions`);
}

export async function createPropositionAction(input: {
  programId: string;
  slug: string;
  kind: PropositionKind;
  targetLabel: string;
  avant?: string;
  apres?: string;
  impact?: string;
  payload: PropositionPayload;
}) {
  const uid = await requireAuth();
  const store = getStore();
  const program = await store.getProgramById(input.programId);
  if (!program) throw new Error("Programme introuvable.");

  const access = await canReadProgram(program);
  if (!access.allowed) throw new Error("Accès refusé sur ce programme.");

  const created = await store.createProposition({
    id: `prop-${randomUUID().slice(0, 12)}`,
    programId: program.id,
    kind: input.kind,
    targetLabel: input.targetLabel.trim().slice(0, 300),
    authorId: uid,
    state: "proposee",
    createdLabel: "à l'instant",
    avant: input.avant?.slice(0, 5000),
    apres: input.apres?.slice(0, 5000),
    impact: input.impact?.slice(0, 500),
    attestations: { atteste: 0, conteste: 0 },
    stars: 0,
    payload: input.payload,
  });
  revalidateAll(program.slug);
  redirect(`/programme/${program.slug}/propositions/${created.id}`);
}

/** Met une proposition au vote — modérateur, collaborateur, propriétaire. */
export async function putToVoteAction(input: { id: string; slug: string }) {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop || !ACTIVE_STATES.includes(prop.state)) return;

  const role = await roleFor(prop.programId);
  if (!canManage(role)) throw new Error("Droits insuffisants.");

  const program = await store.getProgramById(prop.programId);
  await store.updatePropositionState(input.id, "en-vote");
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
  await store.updatePropositionState(input.id, "acceptee");
  await store.ensureMembership(prop.programId, prop.authorId, "contributeur");
  revalidateAll(program?.slug ?? input.slug, input.id);
}

/** Refuse une proposition — collaborateur ou propriétaire. */
export async function refusePropositionAction(input: { id: string; slug: string }) {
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
  await store.updatePropositionState(input.id, "refusee");
  revalidateAll(program?.slug ?? input.slug, input.id);
}

/** Retire une proposition active — réservé à l'auteur (interdit sur acceptée/refusée). */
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

/**
 * Vote d'un membre sur une proposition « en vote ».
 * Charge d'abord la proposition puis vérifie l'appartenance sur `prop.programId`
 * (ne fait jamais confiance à `input.programId` fourni par le client).
 */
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

  await store.castVote(prop.id, uid, parsedVote.data);

  const votes = await store.listVotes(prop.id);
  const oui = votes.filter((v) => v.vote === "oui").length;
  const non = votes.filter((v) => v.vote === "non").length;

  const program = await store.getProgramById(prop.programId);
  revalidateAll(program?.slug ?? input.slug, prop.id);
  return { ok: true, oui, non, myVote: parsedVote.data };
}
