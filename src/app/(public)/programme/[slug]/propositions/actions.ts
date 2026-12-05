"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { currentUserId, requireAuth, roleFor } from "@/lib/auth/guards";
import { applyPropositionPayload } from "@/lib/db/tree-ops";
import type { PropositionKind, PropositionPayload, PropositionState, Role, VoteValue } from "@/types";

const ACTIVE_STATES: PropositionState[] = ["proposee", "en-revue", "en-vote"];
function canDecide(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur";
}
function canManage(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur" || role === "moderateur";
}

// Flux de proposition. « Tout le monde peut proposer » ; « le propriétaire engage
// le programme » (accepter/refuser) — JAMAIS de fusion automatique. L'auteur peut
// retirer sa proposition à tout moment.

function revalidateAll(slug: string, id?: string) {
  revalidatePath(`/programme/${slug}`);
  revalidatePath(`/programme/${slug}/propositions`);
  if (id) revalidatePath(`/programme/${slug}/propositions/${id}`);
  revalidatePath(`/programme/${slug}/top-mesures`);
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
  const created = await getStore().createProposition({
    id: `prop-${Date.now().toString(36)}`,
    programId: input.programId,
    kind: input.kind,
    targetLabel: input.targetLabel,
    authorId: uid,
    state: "proposee",
    createdLabel: "à l'instant",
    avant: input.avant,
    apres: input.apres,
    impact: input.impact,
    attestations: { atteste: 0, conteste: 0 },
    stars: 0,
    payload: input.payload,
  });
  revalidateAll(input.slug);
  redirect(`/programme/${input.slug}/propositions/${created.id}`);
}

/** Met une proposition au vote — modérateur, collaborateur, propriétaire. */
export async function putToVoteAction(input: { id: string; slug: string }) {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop) return;
  if (!ACTIVE_STATES.includes(prop.state)) return;

  const role = await roleFor(prop.programId);
  if (!canManage(role)) throw new Error("Droits insuffisants.");

  await store.updatePropositionState(input.id, "en-vote");
  revalidateAll(input.slug, input.id);
}

/** Accepte et applique une proposition — collaborateur ou propriétaire. */
export async function acceptPropositionAction(input: { id: string; slug: string }) {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop) return;
  if (!ACTIVE_STATES.includes(prop.state)) return;

  const role = await roleFor(prop.programId);
  if (!canDecide(role)) throw new Error("Droits insuffisants : collaborateur ou propriétaire requis.");

  // Application du contenu proposé = nouvelle version de l'arbre (décision humaine).
  if (prop.payload) {
    const program = await store.getProgramById(prop.programId);
    if (program) {
      const blocs = applyPropositionPayload(program.blocs, prop.payload);
      await store.replaceBlocs(prop.programId, blocs);
    }
  }
  await store.updatePropositionState(input.id, "acceptee");
  // Statut « contributeur » mérité dès qu'une proposition est acceptée.
  await store.ensureMembership(prop.programId, prop.authorId, "contributeur");
  revalidateAll(input.slug, input.id);
}

/** Refuse une proposition — collaborateur ou propriétaire. */
export async function refusePropositionAction(input: { id: string; slug: string }) {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop) return;
  if (!ACTIVE_STATES.includes(prop.state)) return;

  const role = await roleFor(prop.programId);
  if (!canDecide(role)) throw new Error("Droits insuffisants : collaborateur ou propriétaire requis.");
  await store.updatePropositionState(input.id, "refusee");
  revalidateAll(input.slug, input.id);
}

export async function retirePropositionAction(input: { id: string; slug: string }) {
  const store = getStore();
  const prop = await store.getProposition(input.id);
  if (!prop) return;
  const uid = await currentUserId();
  if (uid !== prop.authorId) {
    throw new Error("Seul l'auteur peut retirer sa proposition.");
  }
  await store.updatePropositionState(input.id, "retiree");
  revalidateAll(input.slug, input.id);
}

/**
 * Vote d'un membre sur une proposition « en vote ».
 * Tout membre du programme peut voter (oui/non). Le vote est remplaçable.
 * Accessible uniquement quand la proposition est en état « en-vote ».
 */
export async function castVoteAction(input: {
  propositionId: string;
  programId: string;
  slug: string;
  vote: VoteValue;
}): Promise<{ ok: true; oui: number; non: number; myVote: VoteValue } | { error: string }> {
  const uid = await currentUserId();
  if (!uid) return { error: "Connexion requise." };

  const store = getStore();

  // Vérifier que l'utilisateur est membre du programme.
  const role = await roleFor(input.programId);
  if (!role) return { error: "Vous devez être membre du programme pour voter." };

  const prop = await store.getProposition(input.propositionId);
  if (!prop) return { error: "Proposition introuvable." };
  if (prop.state !== "en-vote") return { error: "Cette proposition n'est pas en phase de vote." };

  await store.castVote(input.propositionId, uid, input.vote);

  const votes = await store.listVotes(input.propositionId);
  const oui = votes.filter((v) => v.vote === "oui").length;
  const non = votes.filter((v) => v.vote === "non").length;

  revalidateAll(input.slug, input.propositionId);
  return { ok: true, oui, non, myVote: input.vote };
}
