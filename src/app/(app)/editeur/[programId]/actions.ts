"use server";

import { revalidatePath } from "next/cache";
import { getStore } from "@/lib/db";
import { currentUserId, requireEditor } from "@/lib/auth/guards";
import { applyMeasurePatch, detachAncestors } from "@/lib/db/tree-ops";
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
  ProgramVersion,
  SmartObjective,
  Source,
  Visibility,
} from "@/types";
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
  costing: IndicativeCosting;
  smart: SmartObjective | null;
  detach: boolean;
  sources: Source[];
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  const store = getStore();

  // Garde-fou : ne JAMAIS écraser une mesure avec un payload incomplet (ex. décalage
  // de version client/serveur au hot-reload). Les champs requis doivent être présents.
  if (
    typeof input.title !== "string" ||
    typeof input.body !== "string" ||
    !input.costing
  ) {
    return { ok: true };
  }

  // Côté serveur, `undefined` fonctionne (pas de sérialisation en aval).
  const patch: MeasurePatch = {
    title: input.title,
    body: input.body,
    costing: input.costing,
    smart: input.smart ?? undefined,
    sources: input.sources,
    ...(input.detach ? { copiedFrom: undefined } : {}),
  };

  if (input.detach) {
    const prog = await store.getProgramById(input.programId);
    if (prog) {
      let blocs = applyMeasurePatch(prog.blocs, input.measureId, patch);
      blocs = detachAncestors(blocs, input.measureId);
      await store.replaceBlocs(input.programId, blocs);
    }
  } else {
    await store.updateMeasure(input.programId, input.measureId, patch);
  }

  revalidateProgram(input.slug);
  return { ok: true };
}

export async function saveIntentionAction(input: {
  programId: string;
  slug: string;
  intentionId: string;
  patch: IntentionPatch;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().updateIntention(input.programId, input.intentionId, input.patch);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function saveBlocAction(input: {
  programId: string;
  slug: string;
  blocId: string;
  patch: BlocPatch;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().updateBloc(input.programId, input.blocId, input.patch);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function saveChapterAction(input: {
  programId: string;
  slug: string;
  chapterId: string;
  patch: ChapterPatch;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().updateChapter(input.programId, input.chapterId, input.patch);
  revalidateProgram(input.slug);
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
  await requireEditor(input.programId);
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
  await requireEditor(input.programId);
  await getStore().addIntention(input.programId, input.chapterId, input.intention);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function addMeasureAction(input: {
  programId: string;
  slug: string;
  intentionId: string;
  measure: Measure;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().addMeasure(input.programId, input.intentionId, input.measure);
  revalidateProgram(input.slug);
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
  await requireEditor(input.programId);
  await getStore().updateMacroBudget(input.programId, input.macroBudget);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function setPinnedCitizenBudgetAction(input: {
  programId: string;
  slug: string;
  budgetId: string | null;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().setPinnedCitizenBudget(input.programId, input.budgetId);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function saveAvantProposAction(input: {
  programId: string;
  slug: string;
  avantPropos: string;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().updateAvantPropos(input.programId, input.avantPropos);
  revalidateProgram(input.slug);
  return { ok: true };
}

export async function saveProgramAction(input: {
  programId: string;
  slug: string;
  patch: { title?: string; resume?: string; visibility?: Visibility };
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  await getStore().updateProgram(input.programId, input.patch);
  revalidateProgram(input.slug);
  revalidatePath("/decouvrir");
  return { ok: true };
}

export async function commitVersionAction(input: {
  programId: string;
  slug: string;
  increment: number;
  message?: string;
}): Promise<{ ok: true }> {
  await requireEditor(input.programId);
  const store = getStore();
  const prog = await store.getProgramById(input.programId);
  if (!prog) return { ok: true };

  const newVersion = nextVersion(prog.version, input.increment);
  const userId = (await currentUserId()) ?? prog.ownerId;
  const snapshot: ProgramVersion = {
    id: randomUUID(),
    programId: prog.id,
    version: newVersion,
    blocs: prog.blocs,
    avantPropos: prog.avantPropos,
    macroBudget: prog.macroBudget,
    message: input.message,
    createdBy: userId,
    createdAt: new Date().toISOString(),
  };
  await store.commitVersion(snapshot);
  revalidateProgram(input.slug);
  revalidatePath(`/programme/${input.slug}/versions`);
  return { ok: true };
}
