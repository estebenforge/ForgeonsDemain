import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import {
  PremiersJoursEditorClient,
  type MeasurePickerOption,
  type PremiersJoursDraftItem,
} from "@/components/PremiersJoursEditorClient";
import { getStore } from "@/lib/db";
import { canEdit, requireProgramReadBySlug } from "@/lib/auth/guards";
import { canEditBudget } from "@/lib/permissions";
import { flattenMeasures } from "@/lib/derived";
import { programToCostingInputsV2 } from "@/lib/chiffrage/v2";
import type { PremiersJoursPhase, Program } from "@/types";

export const dynamic = "force-dynamic";

const PHASE_KEYS: PremiersJoursPhase[] = ["jour-1", "semaine-1", "cent-jours"];

export default async function PremiersJoursPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string; draft?: string }>;
}) {
  const { slug } = await params;
  const { preview, draft } = await searchParams;
  const store = getStore();
  const { program, role, isPreviewMode } = await requireProgramReadBySlug(
    slug,
    preview,
  );

  const canSeeDraft = canEdit(role) || canEditBudget(role) || isPreviewMode;
  const wantsDraft = draft === "1" && canSeeDraft;
  const publishedSnapshot =
    !wantsDraft && program.publishedVersionId
      ? await store.getVersion(program.publishedVersionId)
      : null;

  const displayProgram: Program = publishedSnapshot
    ? {
        ...program,
        version: publishedSnapshot.version,
        blocs: publishedSnapshot.blocs,
        avantPropos: publishedSnapshot.avantPropos,
        macroBudget: publishedSnapshot.macroBudget ?? program.macroBudget,
      }
    : program;

  const flattened = flattenMeasures(displayProgram);
  const allMeasures: MeasurePickerOption[] = flattened.map((mc) => ({
    id: mc.measure.id,
    title: mc.measure.title,
    blocTitle: mc.bloc.title,
    isKey: mc.isKey,
  }));

  const costingInputs = programToCostingInputsV2(displayProgram);

  const byTitleLower = new Map(
    flattened.map((mc) => [mc.measure.title.trim().toLowerCase(), mc]),
  );

  const initialItems: PremiersJoursDraftItem[] = [];
  if (program.premiersJours) {
    for (const phase of PHASE_KEYS) {
      for (const item of program.premiersJours.phases[phase] ?? []) {
        const matched = item.measureId
          ? flattened.find((mc) => mc.measure.id === item.measureId)
          : byTitleLower.get(item.label.trim().toLowerCase());
        initialItems.push({
          measureId: matched?.measure.id ?? item.measureId,
          label: matched?.measure.title ?? item.label,
          blocLabel: matched?.bloc.title ?? item.blocLabel,
          isKey: matched?.isKey ?? item.isKey,
          phase,
          vehicule: item.vehicule,
        });
      }
    }
  }

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="premiers-jours"
        role={role}
        displayVersion={displayProgram.version}
        isViewingPublished={Boolean(publishedSnapshot)}
        wantsDraft={wantsDraft}
        isPreviewMode={isPreviewMode}
        previewToken={preview}
        draftSwitchBasePath={`/programme/${program.slug}/premiers-jours`}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-5">
          <h1 className="text-lg font-semibold text-encre">Premiers jours de mandat</h1>
          <p className="mt-0.5 text-xs text-encre-muted">
            Calendrier d&apos;exécution des mesures existantes du programme (Jour 1, Semaine 1, 100 jours).
          </p>
        </div>

        <PremiersJoursEditorClient
          programId={program.id}
          slug={slug}
          canEdit={canEdit(role)}
          initialItems={initialItems}
          allMeasures={allMeasures}
          costingInputs={costingInputs}
        />
      </main>
    </>
  );
}
