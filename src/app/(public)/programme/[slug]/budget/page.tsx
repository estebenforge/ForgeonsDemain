import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { MacroBudgetPanel } from "@/components/MacroBudgetPanel";
import { BudgetTabsClient } from "@/components/BudgetTabsClient";
import type { CitizenBudgetSummary } from "@/components/BudgetTabsClient";
import { MesureCompareClient } from "@/components/MesureCompareClient";
import type { MeasureForCompare, CitizenForCompare } from "@/components/MesureCompareClient";
import { getStore } from "@/lib/db";
import { roleFor } from "@/lib/auth/guards";
import { sumMeasures, DEFAULT_MACRO } from "@/lib/chiffrage/macro";
import { flattenMeasures } from "@/lib/derived";
import type { EcoRating } from "@/types";

export const dynamic = "force-dynamic";

const ECO_POINTS: Record<EcoRating, number> = {
  "+++": 3, "++": 2, "+": 1, "n/a": 0, "-": -1, "--": -2, "---": -3,
};

// Écran 03 — Budget d'ensemble + simulations citoyennes.
export default async function BudgetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();

  const program = await store.getProgramBySlug(slug);
  if (!program) notFound();

  const [citizenBudgets, role] = await Promise.all([
    store.listCitizenBudgets(program.id),
    roleFor(program.id),
  ]);

  const isOwner = role === "proprietaire";
  const naive = sumMeasures(program);
  const macro = program.macroBudget ?? DEFAULT_MACRO;

  // Pre-compute citizen budget summaries server-side
  const measureContexts = flattenMeasures(program);
  const measures = measureContexts;
  const citizenSummaries: CitizenBudgetSummary[] = citizenBudgets.map((cb) => {
    let budgetSum = 0;
    let ecoScore = 0;
    let co2Sum = 0;
    let solsSum = 0;
    let eauSum = 0;
    let overrideCount = 0;
    for (const mc of measures) {
      const id = mc.measure.id;
      const ov = cb.overrides[id];
      if (ov?.budgetValue !== undefined) {
        budgetSum += ov.budgetValue;
        overrideCount++;
      }
      if (ov?.ecoRating) ecoScore += ECO_POINTS[ov.ecoRating];
      co2Sum += ov?.co2Value ?? mc.measure.costing.co2.value ?? 0;
      solsSum += ov?.solsValue ?? mc.measure.costing.sols.value ?? 0;
      eauSum += ov?.eauValue ?? mc.measure.costing.eau.value ?? 0;
    }
    return {
      id: cb.id,
      title: cb.title,
      description: cb.description,
      ownerId: cb.ownerId,
      overrideCount,
      budgetSum,
      ecoScore,
      co2Sum,
      solsSum,
      eauSum,
      unite: (cb.macro ?? macro).unite,
      createdAt: cb.createdAt,
    };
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
                macro-budget — € seulement, jamais l&apos;écologie
              </span>
            </h1>
          </div>
          <Link href={`/programme/${slug}/empreinte`} className="btn">
            ↔ Comparer à l&apos;Empreinte écolo
          </Link>
        </div>

        <BudgetTabsClient
          slug={slug}
          programId={program.id}
          isOwner={isOwner}
          pinnedId={program.pinnedCitizenBudgetId ?? null}
          citizenSummaries={citizenSummaries}
          officialContent={
            <MacroBudgetPanel
              slug={slug}
              programId={program.id}
              naive={naive}
              initial={macro}
            />
          }
        />

        {citizenBudgets.length > 0 && (() => {
          const measuresForCompare: MeasureForCompare[] = measureContexts.map((mc) => ({
            id: mc.measure.id,
            title: mc.measure.title,
            group: `${mc.bloc.title} › ${mc.chapter.title}`,
            budget: mc.measure.costing.budget.value,
            co2: mc.measure.costing.co2.value,
            sols: mc.measure.costing.sols.value,
            eau: mc.measure.costing.eau.value,
          }));
          const citizensForCompare: CitizenForCompare[] = citizenBudgets.map((cb) => ({
            id: cb.id,
            title: cb.title,
            overrides: Object.fromEntries(
              Object.entries(cb.overrides).map(([k, v]) => [
                k,
                { budgetValue: v.budgetValue, co2Value: v.co2Value, solsValue: v.solsValue, eauValue: v.eauValue },
              ]),
            ),
          }));
          return (
            <MesureCompareClient
              measures={measuresForCompare}
              citizens={citizensForCompare}
              defaultCapital="budget"
            />
          );
        })()}
      </main>
    </>
  );
}
