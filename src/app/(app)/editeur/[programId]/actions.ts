"use server";

import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import {
  canEditBudget,
  currentUserId,
  requireBlocEditor,
  requireBudgetEditor,
  requireEditor,
  requireOwner,
  roleFor,
} from "@/lib/auth/guards";
import {
  measureStatusSchema,
  programPatchSchema,
  versionCommitSchema,
} from "@/lib/validation";
import {
  applyMeasurePatch,
  detachAncestors,
  findBlocIdForNode,
} from "@/lib/db/tree-ops";
import type {
  BlocPatch,
  ChapterPatch,
  IntentionPatch,
  MeasurePatch,
} from "@/lib/db/tree-ops";
import type {
  Bloc,
  Chapter,
  IndicativeCosting,
  Intention,
  MacroBudget,
  Measure,
  MeasureStatus,
  ProgramVersion,
  SmartObjective,
  Source,
  Visibility,
} from "@/types";
import {
  measureBudgetV2Schema,
  measureEcologyV2Schema,
  measureRelationCreateSchema,
  type MeasureBudgetV2,
  type MeasureEcologyV2,
  type MeasureRelationItem,
  type MeasureRelationType,
} from "@/lib/chiffrage/v2";
import { nextVersion } from "@/lib/diff";
import { randomUUID } from "node:crypto";

// Server Actions de l'éditeur : écrivent dans la source de vérité (SQLite) puis
// invalident le cache des pages publiques. CHAQUE écriture est gardée par
// requireEditor : seuls propriétaire/collaborateur peuvent modifier l'arbre
// (contrôle d'accès côté serveur, indépendant de l'UI).

function revalidateProgram(slug: string) {
  for (const seg of ["", "/budget", "/empreinte", "/top-mesures", "/premiers-jours"]) {
    revalidatePath(`/programme/${slug}${seg}`);
  }
}

export async function saveMeasureAction(input: {
  programId: string;
  slug: string;
  measureId: string;
  title: string;
  body: string;
  status?: MeasureStatus;
  costing: IndicativeCosting;
  budgetV2?: MeasureBudgetV2;
  ecologieV2?: MeasureEcologyV2;
  smart: SmartObjective | null;
  detach: boolean;
  sources: Source[];
}): Promise<{ ok: true }> {
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  if (!prog) throw new Error("Programme introuvable.");
  const blocId = findBlocIdForNode(prog.blocs, input.measureId);
  if (!blocId) throw new Error("Mesure introuvable.");
  await requireBlocEditor(input.programId, blocId);

  if (
    typeof input.title !== "string" ||
    typeof input.body !== "string" ||
    !input.costing
  ) {
    return { ok: true };
  }

  const parsedStatus = input.status
    ? measureStatusSchema.safeParse(input.status)
    : null;
  const parsedBudgetV2 = input.budgetV2
    ? measureBudgetV2Schema.parse(input.budgetV2)
    : undefined;
  const parsedEcoV2 = input.ecologieV2
    ? measureEcologyV2Schema.parse(input.ecologieV2)
    : undefined;

  const patch: MeasurePatch = {
    title: input.title,
    body: input.body,
    ...(parsedStatus?.success ? { status: parsedStatus.data } : {}),
    costing: input.costing,
    ...(parsedBudgetV2 ? { budgetV2: parsedBudgetV2 } : {}),
    ...(parsedEcoV2 ? { ecologieV2: parsedEcoV2 } : {}),
    smart: input.smart ?? undefined,
    sources: input.sources,
    ...(input.detach ? { copiedFrom: undefined } : {}),
  };

  if (input.detach) {
    let blocs = applyMeasurePatch(prog.blocs, input.measureId, patch);
    blocs = detachAncestors(blocs, input.measureId);
    await store.replaceBlocs(input.programId, blocs);
  } else {
    await store.updateMeasure(input.programId, input.measureId, patch);
  }

  revalidateProgram(prog.slug);
  return { ok: true };
}

export async function addMeasureRelationAction(input: {
  programId: string;
  sourceMeasureId: string;
  targetMeasureId: string;
  type: MeasureRelationType;
  note?: string;
}): Promise<{ ok: true; relation: MeasureRelationItem } | { error: string }> {
  const parsed = measureRelationCreateSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Lien invalide." };
  }
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  if (!prog) return { error: "Programme introuvable." };
  const blocId = findBlocIdForNode(prog.blocs, parsed.data.sourceMeasureId);
  if (!blocId) return { error: "Mesure source introuvable." };
  const role = await roleFor(input.programId);
  if (!canEditBudget(role)) {
    await requireBlocEditor(input.programId, blocId);
  }

  const relation = await store.addMeasureRelation({
    programId: prog.id,
    sourceMeasureId: parsed.data.sourceMeasureId,
    targetMeasureId: parsed.data.targetMeasureId,
    type: parsed.data.type,
    note: parsed.data.note,
  });
  revalidateProgram(prog.slug);
  return { ok: true, relation };
}

export async function removeMeasureRelationAction(input: {
  programId: string;
  sourceMeasureId: string;
  relationId: string;
}): Promise<{ ok: true }> {
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  if (!prog) throw new Error("Programme introuvable.");
  const blocId = findBlocIdForNode(prog.blocs, input.sourceMeasureId);
  if (!blocId) throw new Error("Mesure introuvable.");
  const role = await roleFor(input.programId);
  if (!canEditBudget(role)) {
    await requireBlocEditor(input.programId, blocId);
  }

  await store.removeMeasureRelation(prog.id, input.relationId);
  revalidateProgram(prog.slug);
  return { ok: true };
}

export async function saveIntentionAction(input: {
  programId: string;
  slug: string;
  intentionId: string;
  patch: IntentionPatch;
}): Promise<{ ok: true }> {
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  if (!prog) throw new Error("Programme introuvable.");
  const blocId = findBlocIdForNode(prog.blocs, input.intentionId);
  if (!blocId) throw new Error("Intention introuvable.");
  await requireBlocEditor(input.programId, blocId);
  await store.updateIntention(input.programId, input.intentionId, input.patch);
  revalidateProgram(prog.slug);
  return { ok: true };
}

export async function saveBlocAction(input: {
  programId: string;
  slug: string;
  blocId: string;
  patch: BlocPatch;
}): Promise<{ ok: true }> {
  await requireBlocEditor(input.programId, input.blocId);
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  await store.updateBloc(input.programId, input.blocId, input.patch);
  revalidateProgram(prog?.slug ?? input.slug);
  return { ok: true };
}

export async function saveChapterAction(input: {
  programId: string;
  slug: string;
  chapterId: string;
  patch: ChapterPatch;
}): Promise<{ ok: true }> {
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  if (!prog) throw new Error("Programme introuvable.");
  const blocId = findBlocIdForNode(prog.blocs, input.chapterId);
  if (!blocId) throw new Error("Chapitre introuvable.");
  await requireBlocEditor(input.programId, blocId);
  await store.updateChapter(input.programId, input.chapterId, input.patch);
  revalidateProgram(prog.slug);
  return { ok: true };
}

export async function addBlocAction(input: {
  programId: string;
  slug: string;
  bloc: Bloc;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().addBloc(input.programId, input.bloc);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function addChapterAction(input: {
  programId: string;
  slug: string;
  blocId: string;
  chapter: Chapter;
}): Promise<{ ok: true }> {
  await requireBlocEditor(input.programId, input.blocId);
  await getStore().addChapter(input.programId, input.blocId, input.chapter);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function addIntentionAction(input: {
  programId: string;
  slug: string;
  chapterId: string;
  intention: Intention;
}): Promise<{ ok: true }> {
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  if (!prog) throw new Error("Programme introuvable.");
  const blocId = findBlocIdForNode(prog.blocs, input.chapterId);
  if (!blocId) throw new Error("Chapitre introuvable.");
  await requireBlocEditor(input.programId, blocId);
  await store.addIntention(input.programId, input.chapterId, input.intention);
  revalidateProgram(prog.slug);
  return { ok: true };
}

export async function addMeasureAction(input: {
  programId: string;
  slug: string;
  intentionId: string;
  measure: Measure;
}): Promise<{ ok: true }> {
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  if (!prog) throw new Error("Programme introuvable.");
  const blocId = findBlocIdForNode(prog.blocs, input.intentionId);
  if (!blocId) throw new Error("Intention introuvable.");
  await requireBlocEditor(input.programId, blocId);
  await store.addMeasure(input.programId, input.intentionId, input.measure);
  revalidateProgram(prog.slug);
  return { ok: true };
}

export async function replaceBlocsAction(input: {
  programId: string;
  slug: string;
  blocs: Bloc[];
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().replaceBlocs(input.programId, input.blocs);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function saveMacroBudgetAction(input: {
  programId: string;
  slug: string;
  macroBudget: MacroBudget;
}): Promise<{ ok: true }> {
  await requireBudgetEditor(input.programId);
  await getStore().updateMacroBudget(input.programId, input.macroBudget);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function setPinnedCitizenBudgetAction(input: {
  programId: string;
  slug: string;
  budgetId: string | null;
}): Promise<{ ok: true }> {
  await requireOwner(input.programId);
  const store = getStore();
  if (input.budgetId !== null) {
    const budget = await store.getCitizenBudget(input.budgetId);
    if (!budget || budget.programId !== input.programId) {
      throw new Error("Cette simulation n'appartient pas à ce programme.");
    }
  }
  const program = await store.getProgramById(input.programId);
  await store.setPinnedCitizenBudget(input.programId, input.budgetId);
  revalidateProgram(program?.slug ?? input.slug);
  return { ok: true };
}

export async function saveAvantProposAction(input: {
  programId: string;
  slug: string;
  avantPropos: string;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  const program = await getStore().getProgramById(input.programId);
  await getStore().updateAvantPropos(input.programId, input.avantPropos);
  revalidateProgram(program?.slug ?? input.slug);
  return { ok: true };
}

export async function saveProgramAction(input: {
  programId: string;
  slug: string;
  patch: { title?: string; resume?: string; visibility?: Visibility };
}): Promise<{ ok: true }> {
  const parsed = programPatchSchema.parse(input.patch);
  if (parsed.visibility !== undefined) {
    await requireOwner(input.programId);
  } else {
    await requireEditor(input.programId);
  }
  const program = await getStore().getProgramById(input.programId);
  await getStore().updateProgram(input.programId, parsed);
  revalidateProgram(program?.slug ?? input.slug);
  revalidatePath("/decouvrir");
  return { ok: true };
}

export async function commitVersionAction(input: {
  programId: string;
  slug: string;
  increment: number;
  message?: string;
  publish?: boolean;
  makePublic?: boolean;
}): Promise<{ ok: true; versionId?: string; madePublic?: boolean }> {
  const parsed = versionCommitSchema.parse(input);
  await requireEditor(parsed.programId);
  const wantsMakePublic = Boolean(input.publish && input.makePublic);
  if (wantsMakePublic) {
    await requireOwner(parsed.programId);
  }
  const store = getStore();
  const prog = await store.getProgramById(parsed.programId);
  if (!prog) return { ok: true };

  const newVersion = nextVersion(prog.version, parsed.increment);
  const userId = (await currentUserId()) ?? prog.ownerId;
  const versionId = randomUUID();
  const snapshot: ProgramVersion = {
    id: versionId,
    programId: prog.id,
    version: newVersion,
    isPublished: Boolean(input.publish),
    blocs: prog.blocs,
    avantPropos: prog.avantPropos,
    macroBudget: prog.macroBudget,
    message: parsed.message ?? "",
    createdBy: userId,
    createdAt: new Date().toISOString(),
  };
  await store.commitVersion(snapshot);
  if (wantsMakePublic) {
    await store.publishVersion(prog.id, versionId, true);
    revalidatePath("/decouvrir");
  }
  revalidateProgram(prog.slug);
  revalidatePath(`/programme/${prog.slug}/versions`);
  return { ok: true, versionId, madePublic: wantsMakePublic };
}

export async function publishVersionAction(input: {
  programId: string;
  slug: string;
  versionId: string;
  makePublic?: boolean;
}): Promise<{ ok: true }> {
  if (input.makePublic) {
    await requireOwner(input.programId);
  } else {
    await requireEditor(input.programId);
  }
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  await store.publishVersion(input.programId, input.versionId, Boolean(input.makePublic));
  revalidateProgram(prog?.slug ?? input.slug);
  revalidatePath(`/programme/${prog?.slug ?? input.slug}/versions`);
  revalidatePath("/decouvrir");
  return { ok: true };
}

export async function generatePreviewTokenAction(input: {
  programId: string;
  slug: string;
  ttlHours?: number;
}): Promise<{ ok: true; token: string; expiresAt: string; path: string }> {
  await requireEditor(input.programId);
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  const slug = prog?.slug ?? input.slug;
  const { token, expiresAt } = await store.generatePreviewToken(
    input.programId,
    input.ttlHours ?? 72,
  );
  revalidatePath(`/editeur/${input.programId}`);
  return {
    ok: true,
    token,
    expiresAt,
    path: `/programme/${slug}?preview=${encodeURIComponent(token)}`,
  };
}

export async function revokePreviewTokenAction(input: {
  programId: string;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().revokePreviewToken(input.programId);
  revalidatePath(`/editeur/${input.programId}`);
  return { ok: true };
}

export async function savePremiersJoursAction(input: {
  programId: string;
  slug: string;
  items: { measureId: string; phase: "jour-1" | "semaine-1" | "cent-jours"; vehicule: string }[];
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  await store.savePremiersJours(input.programId, input.items);
  revalidateProgram(prog?.slug ?? input.slug);
  revalidatePath(`/programme/${prog?.slug ?? input.slug}/premiers-jours`);
  return { ok: true };
}
