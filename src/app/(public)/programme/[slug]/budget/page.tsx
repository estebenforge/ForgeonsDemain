import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import { MacroLoopV3Panel } from "@/components/MacroLoopV3Panel";
import {
  BudgetTabsClient,
  type CitizenBudgetSummaryV2,
} from "@/components/BudgetTabsClient";
import { getStore } from "@/lib/db";
import { canEdit, requireProgramReadBySlug } from "@/lib/auth/guards";
import { DEFAULT_MACRO } from "@/lib/chiffrage/macro";
import { normalizeVersion } from "@/lib/diff";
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
  searchParams: Promise<{ draft?: string; preview?: string }>;
}) {
  const { slug } = await params;
  const { draft, preview } = await searchParams;
  const store = getStore();

  const { program, role, isPreviewMode } = await requireProgramReadBySlug(
    slug,
    preview,
  );
  const isEditor = canEdit(role);
  const isOwner = role === "proprietaire";
  const wantsDraft = draft === "1" && (isEditor || isPreviewMode);

  // Même logique claire que /programme/[slug] :
  // Si une version publiée existe et qu'on ne demande pas le brouillon, on affiche le budget publié figé.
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
  const canEditOfficial = isEditor && !isViewingPublished;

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

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* Bandeau Publié vs Brouillon (identique à la page programme) */}
        {isEditor && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-card border border-trait bg-creme-100 px-4 py-2.5 text-xs text-encre-soft">
            <div className="flex flex-wrap items-center gap-2">
              {program.publishedVersionId ? (
                <div className="inline-flex overflow-hidden rounded-full border border-trait bg-surface">
                  <Link
                    href={`/programme/${program.slug}/budget`}
                    className={`px-3 py-1 font-medium ${
                      !wantsDraft
                        ? "bg-encre text-creme-50"
                        : "text-encre-soft hover:text-encre"
                    }`}
                  >
                    ◎ Budget publié (v{normalizeVersion(publishedSnapshot?.version ?? program.version)})
                  </Link>
                  <Link
                    href={`/programme/${program.slug}/budget?draft=1`}
                    className={`px-3 py-1 font-medium ${
                      wantsDraft
                        ? "bg-encre text-creme-50"
                        : "text-encre-soft hover:text-encre"
                    }`}
                  >
                    ✎ Brouillon en cours (v{normalizeVersion(program.version)})
                  </Link>
                </div>
              ) : (
                <span className="rounded-full bg-creme-200 px-2.5 py-1 font-medium text-encre">
                  🔒 Brouillon privé · v{normalizeVersion(program.version)}
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/editeur/${program.id}`} className="btn px-2.5 py-1 text-xs">
                Éditeur complet
              </Link>
              <Link href={`/programme/${program.slug}/versions`} className="btn px-2.5 py-1 text-xs">
                Versions &amp; Publier
              </Link>
            </div>
          </div>
        )}

        {/* En-tête sobre */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">
              <Link href={`/programme/${slug}`} className="hover:underline">
                {displayProgram.title}
              </Link>{" "}
              / budget
            </div>
            <h1 className="mt-1 text-2xl font-semibold">
              Budget &amp; Trajectoire macro
            </h1>
          </div>
          <Link href={`/programme/${slug}/empreinte`} className="btn text-xs">
            ↔ Empreinte écologique (Budget Vert)
          </Link>
        </div>

        <div className="mt-4">
          <ProgramPagesNav slug={slug} active="budget" />
        </div>

        <BudgetTabsClient
          slug={slug}
          programId={program.id}
          isOwner={isOwner}
          pinnedId={program.pinnedCitizenBudgetId ?? null}
          citizenSummaries={citizenSummaries}
          officialContent={
            <MacroLoopV3Panel
              programId={program.id}
              slug={slug}
              programTitle={displayProgram.title}
              canEditOfficial={canEditOfficial}
              isViewingPublished={isViewingPublished}
              initialScenarios={displayProgram.macroBudget?.scenarios}
              inputs={officialInputs}
              relations={allRelations}
            />
          }
        />
      </main>
    </>
  );
}
