"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { canReadProgram, currentUserId } from "@/lib/auth/guards";
import { getStore } from "@/lib/db";
import { citizenBudgetCreateSchema } from "@/lib/validation";
import { citizenMeasureOverrideV2Schema } from "@/lib/chiffrage/v2";
import type { CitizenMeasureOverride, MacroBudget } from "@/types";

function revalidate(slug: string, budgetId?: string) {
  revalidatePath(`/programme/${slug}/simuler`);
  revalidatePath(`/programme/${slug}/budget`);
  revalidatePath(`/programme/${slug}/empreinte`);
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

  const parsed = citizenBudgetCreateSchema.safeParse(input);
  if (!parsed.success) return { ok: false, error: "Données de simulation invalides." };

  const store = getStore();
  const program = await store.getProgramById(parsed.data.programId);
  if (!program) return { ok: false, error: "Programme introuvable." };

  const access = await canReadProgram(program);
  if (!access.allowed) return { ok: false, error: "Accès refusé sur ce programme." };

  const id = `cb-${randomUUID().slice(0, 12)}`;
  const budget = await store.createCitizenBudget({
    id,
    programId: program.id,
    programSlug: program.slug,
    ownerId: userId,
    title: parsed.data.title,
    description: parsed.data.description,
  });
  revalidate(program.slug, budget.id);
  return { ok: true, id: budget.id };
}

export async function saveOverridesAction(input: {
  budgetId: string;
  programSlug: string;
  overrides: Record<string, CitizenMeasureOverride>;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const store = getStore();
  const role = await store.getCitizenBudgetRole(input.budgetId, userId);
  if (!role) return { ok: false, error: "Accès refusé." };

  const budget = await store.getCitizenBudget(input.budgetId);
  if (!budget) return { ok: false, error: "Simulation introuvable." };

  const validatedOverrides: Record<string, CitizenMeasureOverride> = {};
  for (const [measureId, rawOv] of Object.entries(input.overrides ?? {})) {
    if (!measureId || measureId.length > 128) continue;
    if (rawOv.v2 !== undefined) {
      const parsedV2 = citizenMeasureOverrideV2Schema.safeParse(rawOv.v2);
      if (!parsedV2.success) {
        return { ok: false, error: `Surcharge invalide sur la mesure ${measureId}.` };
      }
      validatedOverrides[measureId] = {
        ...rawOv,
        v2: parsedV2.data,
      };
    } else {
      validatedOverrides[measureId] = rawOv;
    }
  }

  await store.updateCitizenBudget(input.budgetId, { overrides: validatedOverrides });
  revalidate(budget.programSlug, input.budgetId);
  return { ok: true };
}

export async function saveCitizenMacroAction(input: {
  budgetId: string;
  programSlug: string;
  macro: MacroBudget;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const store = getStore();
  const role = await store.getCitizenBudgetRole(input.budgetId, userId);
  if (!role) return { ok: false, error: "Accès refusé." };

  const budget = await store.getCitizenBudget(input.budgetId);
  if (!budget) return { ok: false, error: "Simulation introuvable." };

  await store.updateCitizenBudget(input.budgetId, { macro: input.macro });
  revalidate(budget.programSlug, input.budgetId);
  return { ok: true };
}

export async function deleteCitizenBudgetAction(input: {
  budgetId: string;
  programSlug: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const store = getStore();
  const role = await store.getCitizenBudgetRole(input.budgetId, userId);
  if (role !== "proprietaire") {
    return { ok: false, error: "Seul le propriétaire peut supprimer." };
  }

  const budget = await store.getCitizenBudget(input.budgetId);
  await store.deleteCitizenBudget(input.budgetId);
  revalidate(budget?.programSlug ?? input.programSlug);
  return { ok: true };
}

export async function addMemberAction(input: {
  budgetId: string;
  programSlug: string;
  userEmail: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  const store = getStore();
  const role = await store.getCitizenBudgetRole(input.budgetId, userId);
  if (role !== "proprietaire") {
    return { ok: false, error: "Seul le propriétaire peut gérer les membres." };
  }

  const target = await store.getUserByEmail(input.userEmail);
  if (!target) return { ok: false, error: "Aucun compte trouvé pour cet e-mail." };

  const budget = await store.getCitizenBudget(input.budgetId);
  await store.addCitizenBudgetMember(input.budgetId, target.id, "contributeur");
  revalidate(budget?.programSlug ?? input.programSlug, input.budgetId);
  return { ok: true };
}

export async function removeMemberAction(input: {
  budgetId: string;
  programSlug: string;
  memberId: string;
}): Promise<{ ok: true } | { ok: false; error: string }> {
  const userId = await currentUserId();
  if (!userId) return { ok: false, error: "Connexion requise." };

  if (input.memberId === userId) {
    return { ok: false, error: "Le propriétaire ne peut pas se retirer lui-même." };
  }

  const store = getStore();
  const role = await store.getCitizenBudgetRole(input.budgetId, userId);
  if (role !== "proprietaire") {
    return { ok: false, error: "Seul le propriétaire peut gérer les membres." };
  }

  const budget = await store.getCitizenBudget(input.budgetId);
  await store.removeCitizenBudgetMember(input.budgetId, input.memberId);
  revalidate(budget?.programSlug ?? input.programSlug, input.budgetId);
  return { ok: true };
}
