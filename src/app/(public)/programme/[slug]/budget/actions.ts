"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStore } from "@/lib/db";
import {
  canEdit,
  canReadProgram,
  requireAuth,
  roleFor,
} from "@/lib/auth/guards";
import {
  measureBudgetV2Schema,
  type MeasureBudgetV2,
} from "@/lib/chiffrage/v2/types";
import { DEFAULT_MACRO } from "@/lib/chiffrage/macro";

const quickUpdateSchema = z.object({
  programId: z.string().min(1).max(128),
  slug: z.string().min(1).max(128),
  measureId: z.string().min(1).max(128),
  budgetV2: measureBudgetV2Schema,
});

export async function quickUpdateMeasureBudgetAction(input: {
  programId: string;
  slug: string;
  measureId: string;
  budgetV2: MeasureBudgetV2;
}): Promise<{ ok: true } | { error: string }> {
  const parsed = quickUpdateSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Données budgétaires invalides." };
  }

  const role = await roleFor(parsed.data.programId);
  if (!canEdit(role)) {
    return { error: "Seuls le propriétaire et les collaborateurs peuvent modifier le chiffrage officiel." };
  }

  await getStore().updateMeasure(parsed.data.programId, parsed.data.measureId, {
    budgetV2: parsed.data.budgetV2,
  });

  revalidatePath(`/programme/${parsed.data.slug}/budget`);
  revalidatePath(`/programme/${parsed.data.slug}`);
  revalidatePath(`/editeur/${parsed.data.programId}`);
  return { ok: true };
}

const saveSimSchema = z.object({
  programId: z.string().min(1).max(128),
  slug: z.string().min(1).max(128),
  title: z.string().trim().min(2).max(160),
  description: z.string().trim().max(1000).optional(),
  croissancePib: z.number().finite().min(-0.15).max(0.15),
  inflation: z.number().finite().min(-0.05).max(0.3),
});

export async function saveMacroSimulationAction(input: {
  programId: string;
  slug: string;
  title: string;
  description?: string;
  croissancePib: number;
  inflation: number;
}): Promise<{ ok: true; budgetId: string } | { error: string }> {
  let userId: string;
  try {
    userId = await requireAuth();
  } catch {
    return { error: "Connectez-vous pour enregistrer une simulation citoyenne." };
  }

  const parsed = saveSimSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Paramètres de simulation invalides." };
  }

  const store = getStore();
  const program = await store.getProgramById(parsed.data.programId);
  if (!program) return { error: "Programme introuvable." };

  const access = await canReadProgram(program);
  if (!access.allowed) return { error: "Accès refusé sur ce programme." };

  const id = `cb-${randomUUID().slice(0, 10)}`;
  const created = await store.createCitizenBudget({
    id,
    programId: program.id,
    programSlug: program.slug,
    ownerId: userId,
    title: parsed.data.title,
    description: parsed.data.description,
  });

  const baseMacro = program.macroBudget ?? DEFAULT_MACRO;
  await store.updateCitizenBudget(created.id, {
    macro: {
      ...baseMacro,
      croissance: parsed.data.croissancePib,
      inflation: parsed.data.inflation,
    },
  });

  revalidatePath(`/programme/${parsed.data.slug}/budget`);
  return { ok: true, budgetId: created.id };
}
