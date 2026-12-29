import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import { BudgetV2Panel } from "@/components/BudgetV2Panel";
import { MacroLoopV3Panel } from "@/components/MacroLoopV3Panel";
import {
  BudgetTabsClient,
  type CitizenBudgetSummaryV2,
} from "@/components/BudgetTabsClient";
import {
  MesureCompareClient,
  type CitizenForCompare,
  type MeasureForCompare,
} from "@/components/MesureCompareClient";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { DEFAULT_MACRO } from "@/lib/chiffrage/macro";
import {
  applyCitizenOverlayV2,
  budgetAnnualizedSignedEur,
  citizenBudgetToOverlayV2,
  computeSimulationDiffV2,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";
import { flattenMeasures } from "@/lib/derived";

export const dynamic = "force-dynamic";

// Écran 03 — Budget d'ensemble v2 (euros normalisés, couverture explicite) + simulations citoyennes.
export default async function BudgetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();

  const { program, role } = await requireProgramReadBySlug(slug);
  const citizenBudgets = await store.listCitizenBudgets(program.id);

  const isOwner = role === "proprietaire";
  const macro = program.macroBudget ?? DEFAULT_MACRO;
  const macroV2 = macroLegacyToV2(macro);

  const officialInputs = programToCostingInputsV2(program);
  const measureContexts = flattenMeasures(program);
  const allRelations = measureContexts.flatMap((mc) => mc.measure.relations ?? []);
  const contextById = new Map(measureContexts.map((mc) => [mc.measure.id, mc]));

  const unestimatedMeasures = officialInputs
    .filter((m) => m.budget.status === "non_chiffre")
    .map((m) => ({
      id: m.measureId,
      title: m.title,
      blocTitle: m.blocTitle,
    }));

  // Pré-calcul v2 côté serveur de chaque simulation citoyenne (zéro ecoScore)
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

  // Données normalisées v2 pour la comparaison mesure par mesure
  const measuresForCompare: MeasureForCompare[] = officialInputs.map((m) => {
    const mc = contextById.get(m.measureId);
    return {
      id: m.measureId,
      title: m.title,
      group: mc ? `${mc.bloc.title} › ${mc.chapter.title}` : m.blocTitle,
      budget: budgetAnnualizedSignedEur(m.budget),
      co2: m.ecologie.physical?.co2TonnesPerYear,
      sols: m.ecologie.physical?.solsHectares,
      eau: m.ecologie.physical?.eauMillionM3PerYear,
    };
  });

  const citizensForCompare: CitizenForCompare[] = citizenBudgets.map((cb) => {
    const overlay = citizenBudgetToOverlayV2(cb, macro.unite);
    const overrides: CitizenForCompare["overrides"] = {};
    for (const [mId, ov] of Object.entries(overlay.overrides)) {
      overrides[mId] = {
        budgetValue: ov.budget ? budgetAnnualizedSignedEur(ov.budget) : undefined,
        co2Value: ov.physical?.co2TonnesPerYear,
        solsValue: ov.physical?.solsHectares,
        eauValue: ov.physical?.eauMillionM3PerYear,
      };
    }
    return { id: cb.id, title: cb.title, overrides };
  });

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">
              <Link href={`/programme/${slug}`} className="hover:underline">
                {program.title}
              </Link>{" "}
              / budget
            </div>
            <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold">
              Budget d&apos;ensemble
              <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs font-normal text-encre-muted">
                Chiffrage v2 — € normalisés, jamais fusionnés avec l&apos;écologie
              </span>
            </h1>
          </div>
          <Link href={`/programme/${slug}/empreinte`} className="btn">
            ↔ Comparer à l&apos;Empreinte (Budget Vert)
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
            <div className="space-y-6">
              <MacroLoopV3Panel
                programTitle={program.title}
                inputs={officialInputs}
                relations={allRelations}
              />
              <BudgetV2Panel
                slug={slug}
                programId={program.id}
                measures={officialInputs}
                initialMacro={macro}
                unestimatedMeasures={unestimatedMeasures}
              />
            </div>
          }
        />

        {citizensForCompare.length > 0 && (
          <MesureCompareClient
            measures={measuresForCompare}
            citizens={citizensForCompare}
            defaultCapital="budget"
          />
        )}
      </main>
    </>
  );
}
