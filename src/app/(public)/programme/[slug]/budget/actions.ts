"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { getStore } from "@/lib/db";
import {
  canEditBudget,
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
  if (!canEditBudget(role)) {
    return {
      error:
        "Seuls le propriétaire, les collaborateurs et les gestionnaires budget peuvent modifier le chiffrage officiel.",
    };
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

const savedScenarioSchema = z.object({
  id: z.string().trim().min(1).max(64),
  label: z.string().trim().min(1).max(80),
  regime: z.enum(["standard", "tension", "rupture_monetaire"]),
  croissanceReelleTendancielle: z.number().finite().min(-0.15).max(0.15),
  inflationTendancielle: z.number().finite().min(-0.05).max(0.3),
  spreadShockBps: z.number().finite().min(-500).max(2000),
  inflationShock: z.number().finite().min(-0.1).max(0.3),
  growthShock: z.number().finite().min(-0.2).max(0.15),
  multiplierScale: z.number().finite().min(0.2).max(2.0),
  maturiteMoyenneDetteAnnees: z.number().finite().min(1).max(30),
  partDetteIndexeeInflation: z.number().finite().min(0).max(1),
});

const saveScenariosSchema = z.object({
  programId: z.string().min(1).max(128),
  slug: z.string().min(1).max(128),
  scenarios: z.array(savedScenarioSchema).min(1).max(10),
});

export async function saveProgramScenariosAction(input: {
  programId: string;
  slug: string;
  scenarios: z.infer<typeof savedScenarioSchema>[];
}): Promise<{ ok: true } | { error: string }> {
  const parsed = saveScenariosSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Scénarios invalides." };
  }

  const role = await roleFor(parsed.data.programId);
  if (!canEditBudget(role)) {
    return {
      error:
        "Seuls le propriétaire, les collaborateurs et les gestionnaires budget peuvent modifier les scénarios du programme.",
    };
  }

  const store = getStore();
  const program = await store.getProgramById(parsed.data.programId);
  if (!program) return { error: "Programme introuvable." };

  const baseMacro = program.macroBudget ?? DEFAULT_MACRO;
  await store.updateMacroBudget(program.id, {
    ...baseMacro,
    scenarios: parsed.data.scenarios,
  });

  revalidatePath(`/programme/${parsed.data.slug}/budget`);
  return { ok: true };
}

const vigilancePointSchema = z.object({
  id: z.string().trim().min(1).max(64),
  severity: z.enum(["info", "warning", "critical"]),
  title: z
    .string()
    .trim()
    .min(1, "Le titre d'un point de vigilance ne peut pas être vide.")
    .max(160),
  detail: z.string().trim().max(1000),
});

const saveVigilanceSchema = z.object({
  programId: z.string().min(1).max(128),
  slug: z.string().min(1).max(128),
  vigilancePoints: z.array(vigilancePointSchema).max(20).nullable(),
});

export async function saveProgramVigilanceAction(input: {
  programId: string;
  slug: string;
  vigilancePoints: z.infer<typeof vigilancePointSchema>[] | null;
}): Promise<{ ok: true } | { error: string }> {
  const parsed = saveVigilanceSchema.safeParse(input);
  if (!parsed.success) {
    return {
      error: parsed.error.issues[0]?.message ?? "Points de vigilance invalides.",
    };
  }

  const role = await roleFor(parsed.data.programId);
  if (!canEditBudget(role)) {
    return {
      error:
        "Seuls le propriétaire, les collaborateurs et les gestionnaires budget peuvent modifier les points de vigilance.",
    };
  }

  const store = getStore();
  const program = await store.getProgramById(parsed.data.programId);
  if (!program) return { error: "Programme introuvable." };

  const baseMacro = program.macroBudget ?? DEFAULT_MACRO;
  const nextMacro = { ...baseMacro };
  if (parsed.data.vigilancePoints === null) {
    delete nextMacro.vigilancePoints;
  } else {
    nextMacro.vigilancePoints = parsed.data.vigilancePoints;
  }

  await store.updateMacroBudget(program.id, nextMacro);

  revalidatePath(`/programme/${parsed.data.slug}/budget`);
  return { ok: true };
}
