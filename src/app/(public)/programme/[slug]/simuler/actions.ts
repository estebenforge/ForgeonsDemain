"use server";

import { revalidatePath } from "next/cache";
import { currentUserId } from "@/lib/auth/guards";
import { getStore } from "@/lib/db";
import type { CitizenMeasureOverride, MacroBudget } from "@/types";

function revalidate(slug: string, budgetId?: string) {
  revalidatePath(`/programme/${slug}/simuler`);
  if (budgetId) revalidatePath(`/programme/${slug}/simuler/${budgetId}`);
}

export async function createCitizenBudgetAction(input: {
  programId: string;
  programSlug: string;
  title: string;
  description?: string;
}): Promise<{ ok: true; id: string } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const id = `cb-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const budget = await getStore().createCitizenBudget({
    id,
    programId: input.programId,
    programSlug: input.programSlug,
    ownerId: userId,
    title: input.title,
    description: input.description,
  });
  revalidate(input.programSlug, budget.id);
  return { ok: true, id: budget.id };
}

export async function saveOverridesAction(input: {
  budgetId: string;
  programSlug: string;
  overrides: Record<string, CitizenMeasureOverride>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const role = await getStore().getCitizenBudgetRole(input.budgetId, userId);
  if (!role) return { ok: false, error: "Accès refusé." };

  await getStore().updateCitizenBudget(input.budgetId, { overrides: input.overrides });
  revalidate(input.programSlug, input.budgetId);
  return { ok: true };
}

export async function saveCitizenMacroAction(input: {
  budgetId: string;
  programSlug: string;
  macro: MacroBudget;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const role = await getStore().getCitizenBudgetRole(input.budgetId, userId);
  if (!role) return { ok: false, error: "Accès refusé." };

  await getStore().updateCitizenBudget(input.budgetId, { macro: input.macro });
  revalidate(input.programSlug, input.budgetId);
  return { ok: true };
}

export async function deleteCitizenBudgetAction(input: {
  budgetId: string;
  programSlug: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const role = await getStore().getCitizenBudgetRole(input.budgetId, userId);
  if (role !== "proprietaire") return { ok: false, error: "Seul le propriétaire peut supprimer." };

  await getStore().deleteCitizenBudget(input.budgetId);
  revalidate(input.programSlug);
  return { ok: true };
}

export async function addMemberAction(input: {
  budgetId: string;
  programSlug: string;
  userEmail: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const role = await getStore().getCitizenBudgetRole(input.budgetId, userId);
  if (role !== "proprietaire") return { ok: false, error: "Seul le propriétaire peut gérer les membres." };

  const target = await getStore().getUserByEmail(input.userEmail);
  if (!target) return { ok: false, error: "Aucun compte trouvé pour cet e-mail." };

  await getStore().addCitizenBudgetMember(input.budgetId, target.id, "contributeur");
  revalidate(input.programSlug, input.budgetId);
  return { ok: true };
}

export async function removeMemberAction(input: {
  budgetId: string;
  programSlug: string;
  memberId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const role = await getStore().getCitizenBudgetRole(input.budgetId, userId);
  if (role !== "proprietaire") return { ok: false, error: "Seul le propriétaire peut gérer les membres." };

  await getStore().removeCitizenBudgetMember(input.budgetId, input.memberId);
  revalidate(input.programSlug, input.budgetId);
  return { ok: true };
}
