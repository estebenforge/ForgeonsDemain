import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { MacroLoopV3Panel } from "@/components/MacroLoopV3Panel";
import {
  BudgetTabsClient,
  type CitizenBudgetSummaryV2,
} from "@/components/BudgetTabsClient";
import { getStore } from "@/lib/db";
import { canEditBudget, requireProgramReadBySlug } from "@/lib/auth/guards";
import { DEFAULT_MACRO } from "@/lib/chiffrage/macro";
import {
  applyCitizenOverlayV2,
  citizenBudgetToOverlayV2,
  computeSimulationDiffV2,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";
import { flattenMeasures } from "@/lib/derived";
import type { Program } from "@/types";

export const dynamic = "force-dynamic";

// Écran 03 — Budget & Bouclage macroéconomique (Publié vs Brouillon, Mode lecture / Mode édition).
export default async function BudgetPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ draft?: string; preview?: string; edit?: string }>;
}) {
  const { slug } = await params;
  const { draft, preview, edit } = await searchParams;
  const store = getStore();

  const { program, role, isPreviewMode } = await requireProgramReadBySlug(
    slug,
    preview,
  );
  const canManageBudget = canEditBudget(role);
  const isOwner = role === "proprietaire";
  const wantsEdit = edit === "1" && canManageBudget;
  const wantsDraft =
    (draft === "1" && (canManageBudget || isPreviewMode)) ||
    (wantsEdit && Boolean(program.publishedVersionId));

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

  const isViewingPublished = Boolean(publishedSnapshot);
  const canEditOfficial = canManageBudget && !isViewingPublished;
  const isEditingBudget = wantsEdit && canEditOfficial;

  const citizenBudgets = await store.listCitizenBudgets(program.id);
  const macro = displayProgram.macroBudget ?? DEFAULT_MACRO;
  const macroV2 = macroLegacyToV2(macro);

  const officialInputs = programToCostingInputsV2(displayProgram);
  const measureContexts = flattenMeasures(displayProgram);
  const allRelations = measureContexts.flatMap((mc) => mc.measure.relations ?? []);

  const citizenSummaries: CitizenBudgetSummaryV2[] = citizenBudgets.map((cb) => {
    const overlay = citizenBudgetToOverlayV2(cb, macro.unite);
    const applied = applyCitizenOverlayV2(officialInputs, overlay);
    const diff = computeSimulationDiffV2(officialInputs, overlay, macroV2);

    return {
      id: cb.id,
      title: cb.title,
      description: cb.description,
      ownerId: cb.ownerId,
      overriddenBudgetCount: applied.overriddenBudgetCount,
      reclassifiedAxesCount: diff.reclassifiedMeasures.length,
      totalMeasures: officialInputs.length,
      depensesAnnualizedEur: diff.simulatedBudget.depenses.annualizedAvgEur,
      recettesAnnualizedEur: diff.simulatedBudget.recettes.annualizedAvgEur,
      soldeAnnualizedEur: diff.simulatedBudget.measuresNetBalance.annualizedAvgEur,
      soldeDeltaEur: diff.budgetDelta.soldeAnnualizedEur,
      unestimatedCount: diff.simulatedBudget.coverage.unestimatedCount,
      co2Net: diff.simulatedEmpreinte.physical.co2.netTotal,
      solsNet: diff.simulatedEmpreinte.physical.sols.netTotal,
      eauNet: diff.simulatedEmpreinte.physical.eau.netTotal,
      createdAt: cb.createdAt,
    };
  });

  const editBudgetHref = `/programme/${program.slug}/budget?${program.publishedVersionId ? "draft=1&" : ""}edit=1`;
  const exitEditBudgetHref = `/programme/${program.slug}/budget${wantsDraft ? "?draft=1" : ""}`;

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="budget"
        role={role}
        displayVersion={displayProgram.version}
        isViewingPublished={isViewingPublished}
        wantsDraft={wantsDraft}
        isPreviewMode={isPreviewMode}
        previewToken={preview}
        draftSwitchBasePath={`/programme/${program.slug}/budget`}
        actions={
          !isOwner ? (
            <Link
              href={`/programme/${slug}/simuler`}
              className="btn px-3 py-1.5 text-xs"
            >
              Simulation citoyenne
            </Link>
          ) : undefined
        }
        editAction={
          canManageBudget ? (
            isEditingBudget ? (
              <Link
                href={exitEditBudgetHref}
                className="btn border-encre bg-encre px-3 py-1.5 text-xs font-medium text-creme-50"
              >
                Terminer l&apos;édition
              </Link>
            ) : (
              <Link
                href={editBudgetHref}
                className="btn btn-primary px-3 py-1.5 text-xs font-medium"
              >
                Éditer
              </Link>
            )
          ) : null
        }
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <BudgetTabsClient
          slug={slug}
          programId={program.id}
          isOwner={isOwner}
          pinnedId={program.pinnedCitizenBudgetId ?? null}
          citizenSummaries={citizenSummaries}
          officialContent={
            <MacroLoopV3Panel
              key={`${isViewingPublished ? "published" : "draft"}-${isEditingBudget ? "edit" : "read"}`}
              programId={program.id}
              slug={slug}
              programTitle={displayProgram.title}
              canEditOfficial={canEditOfficial}
              editMode={isEditingBudget}
              initialScenarios={displayProgram.macroBudget?.scenarios}
              initialVigilancePoints={displayProgram.macroBudget?.vigilancePoints}
              inputs={officialInputs}
              relations={allRelations}
            />
          }
        />
      </main>
    </>
  );
}
