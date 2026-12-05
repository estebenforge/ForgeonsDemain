"use server";

import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import {
  assignableRoles,
  canAssignRole,
  canRemoveMember,
  currentUserId,
  requireModerator,
} from "@/lib/auth/guards";
import type { Role } from "@/types";

import { roleSchema } from "@/lib/validation";

function revalidateCommunaute(slug: string, programId: string) {
  revalidatePath(`/programme/${slug}`);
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
}): Promise<{ ok: true } | { error: string }> {
  const myRole = await requireModerator(input.programId);

  if (!assignableRoles(myRole).includes(input.role)) {
    return { error: "Vous ne pouvez pas attribuer ce rôle." };
  }

  const store = getStore();
  const user = await store.getUserByEmail(input.email.trim().toLowerCase());
  if (!user) {
    return { error: `Aucun compte trouvé pour l'adresse « ${input.email} ». L'utilisateur doit d'abord se connecter sur Forgeons Demain.` };
  }

  const existing = (await store.listMemberships(input.programId)).find(
    (m) => m.userId === user.id,
  );
  if (existing) {
    return { error: `${user.name} est déjà membre (${existing.role}).` };
  }

  await store.setMemberRole(input.programId, user.id, input.role);
  revalidateCommunaute(input.slug, input.programId);
  return { ok: true };
}
