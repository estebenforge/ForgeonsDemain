"use server";

import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import {
  assignableRoles,
  canAssignRole,
  canRemoveMember,
  currentUserId,
  requireEditor,
  requireModerator,
  requireOwner,
} from "@/lib/auth/guards";
import {
  governanceSchema,
  invitationCreateSchema,
  roleSchema,
} from "@/lib/validation";
import type { InvitationLink, ProgramGovernance, Role } from "@/types";

function revalidateCommunaute(slug: string, programId: string) {
  revalidatePath(`/programme/${slug}`);
  revalidatePath(`/programme/${slug}/propositions`);
  revalidatePath(`/editeur/${programId}`);
  revalidatePath(`/editeur/${programId}/communaute`);
}

export async function setMemberRoleAction(input: {
  programId: string;
  slug: string;
  targetUserId: string;
  newRole: Role;
}): Promise<{ ok: true } | { error: string }> {
  const myRole = await requireModerator(input.programId);
  const myId = await currentUserId();

  if (myId === input.targetUserId) {
    return { error: "Vous ne pouvez pas modifier votre propre rôle." };
  }

  const parsedRole = roleSchema.safeParse(input.newRole);
  if (!parsedRole.success) return { error: "Rôle invalide." };

  const store = getStore();
  const program = await store.getProgramById(input.programId);
  if (!program) return { error: "Programme introuvable." };
  if (input.targetUserId === program.ownerId) {
    return { error: "Le propriétaire fondateur du programme ne peut pas être rétrogradé." };
  }

  const targetMembership = (await store.listMemberships(input.programId)).find(
    (m) => m.userId === input.targetUserId,
  );
  const targetCurrentRole = targetMembership?.role ?? null;

  if (!canAssignRole(myRole, targetCurrentRole, parsedRole.data)) {
    return { error: "Vous n'avez pas les droits pour attribuer ce rôle." };
  }

  await store.setMemberRole(input.programId, input.targetUserId, parsedRole.data);
  await store.createNotification({
    userId: input.targetUserId,
    actorId: myId,
    programId: program.id,
    type: "role_modifie",
    title: `Votre rôle sur « ${program.title} » est désormais : ${parsedRole.data}`,
    linkUrl: `/programme/${program.slug}`,
  });
  revalidateCommunaute(program.slug, input.programId);
  return { ok: true };
}

export async function removeMemberAction(input: {
  programId: string;
  slug: string;
  targetUserId: string;
}): Promise<{ ok: true } | { error: string }> {
  const myRole = await requireModerator(input.programId);
  const myId = await currentUserId();

  if (myId === input.targetUserId) {
    return { error: "Vous ne pouvez pas vous retirer vous-même." };
  }

  const store = getStore();
  const program = await store.getProgramById(input.programId);
  if (!program) return { error: "Programme introuvable." };
  if (input.targetUserId === program.ownerId) {
    return { error: "Le propriétaire fondateur ne peut pas être retiré." };
  }

  const targetMembership = (await store.listMemberships(input.programId)).find(
    (m) => m.userId === input.targetUserId,
  );
  if (!targetMembership) return { ok: true };

  if (!canRemoveMember(myRole, targetMembership.role)) {
    return { error: "Vous n'avez pas les droits pour retirer ce membre." };
  }

  await store.removeMember(input.programId, input.targetUserId);
  revalidateCommunaute(program.slug, input.programId);
  return { ok: true };
}

export async function inviteMemberAction(input: {
  programId: string;
  slug: string;
  email: string;
  role: Role;
}): Promise<
  | {
      ok: true;
      member: {
        userId: string;
        role: Role;
        user: { id: string; name: string; badge: import("@/types").Badge; verified: boolean };
      };
    }
  | { error: string }
> {
  const myRole = await requireModerator(input.programId);

  if (!assignableRoles(myRole).includes(input.role)) {
    return { error: "Vous ne pouvez pas attribuer ce rôle." };
  }

  const store = getStore();
  const user = await store.getUserByEmail(input.email.trim().toLowerCase());
  if (!user) {
    return {
      error:
        "Aucun compte trouvé pour cette adresse. Créez plutôt un lien d'invitation partageable ci-dessus.",
    };
  }

  const existing = (await store.listMemberships(input.programId)).find(
    (m) => m.userId === user.id,
  );
  if (existing) {
    return { error: `${user.name} est déjà membre (${existing.role.replaceAll("_", " ")}).` };
  }

  const program = await store.getProgramById(input.programId);
  await store.setMemberRole(input.programId, user.id, input.role);
  revalidateCommunaute(program?.slug ?? input.slug, input.programId);
  return {
    ok: true,
    member: {
      userId: user.id,
      role: input.role,
      user: {
        id: user.id,
        name: user.name,
        badge: user.badge,
        verified: user.verified,
      },
    },
  };
}

/** Assigne les référents d'un Bloc (commission thématique). */
export async function setBlocReferentsAction(input: {
  programId: string;
  blocId: string;
  userIds: string[];
}): Promise<{ ok: true } | { error: string }> {
  await requireEditor(input.programId);
  const store = getStore();
  const program = await store.getProgramById(input.programId);
  if (!program) return { error: "Programme introuvable." };
  if (!program.blocs.some((b) => b.id === input.blocId)) {
    return { error: "Bloc introuvable dans ce programme." };
  }

  const memberIds = new Set(
    (await store.listMemberships(input.programId)).map((m) => m.userId),
  );
  const validUserIds = input.userIds.filter((uid) => memberIds.has(uid));

  await store.setBlocReferents(input.blocId, validUserIds);
  revalidateCommunaute(program.slug, input.programId);
  return { ok: true };
}

/** Crée un lien d'invitation partageable `/rejoindre/[code]`. */
export async function createInvitationLinkAction(input: {
  programId: string;
  role: "collaborateur" | "gestionnaire_budget" | "referent" | "moderateur" | "contributeur";
  scopedBlocIds: string[];
  expiresInDays: number;
  maxUses?: number | null;
}): Promise<{ ok: true; link: InvitationLink } | { error: string }> {
  const myRole = await requireModerator(input.programId);
  const myId = await currentUserId();
  if (!myId) return { error: "Connexion requise." };

  const parsed = invitationCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Paramètres invalides." };
  }
  if (!assignableRoles(myRole).includes(parsed.data.role)) {
    return { error: "Vous ne pouvez pas créer d'invitation pour ce rôle." };
  }

  const store = getStore();
  const program = await store.getProgramById(parsed.data.programId);
  if (!program) return { error: "Programme introuvable." };

  const validBlocIds =
    parsed.data.role === "referent"
      ? parsed.data.scopedBlocIds.filter((bid) =>
          program.blocs.some((b) => b.id === bid),
        )
      : [];

  const expiresAt = new Date(
    Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000,
  );
  const link = await store.createInvitationLink({
    programId: program.id,
    role: parsed.data.role,
    scopedBlocIds: validBlocIds,
    createdById: myId,
    expiresAt,
    maxUses: parsed.data.maxUses ?? null,
  });

  revalidateCommunaute(program.slug, program.id);
  return { ok: true, link };
}

/** Révoque un lien d'invitation existant. */
export async function revokeInvitationLinkAction(input: {
  programId: string;
  linkId: string;
}): Promise<{ ok: true } | { error: string }> {
  await requireModerator(input.programId);
  const store = getStore();
  const program = await store.getProgramById(input.programId);
  await store.revokeInvitationLink(input.linkId, input.programId);
  if (program) revalidateCommunaute(program.slug, program.id);
  return { ok: true };
}

/** Met à jour les règles de vote et d'ouverture des propositions (propriétaire uniquement). */
export async function saveGovernanceAction(input: {
  programId: string;
  governance: ProgramGovernance;
}): Promise<{ ok: true } | { error: string }> {
  await requireOwner(input.programId);
  const parsed = governanceSchema.safeParse(input.governance);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Règles de vote invalides." };
  }
  const store = getStore();
  const program = await store.getProgramById(input.programId);
  if (!program) return { error: "Programme introuvable." };

  await store.updateProgramGovernance(program.id, {
    voteMode: parsed.data.voteMode,
    voteThresholdCount: parsed.data.voteThresholdCount,
    voteThresholdPercent: parsed.data.voteThresholdPercent,
    voteMinVoters: parsed.data.voteMinVoters ?? null,
    voteDurationDays: parsed.data.voteDurationDays ?? null,
    propositionsPolicy: parsed.data.propositionsPolicy,
  });
  revalidateCommunaute(program.slug, program.id);
  return { ok: true };
}
