import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import {
  EmpreinteBudgetVertClient,
  type CitizenEmpreinteDiffItem,
} from "@/components/EmpreinteBudgetVertClient";
import {
  MesureCompareClient,
  type CitizenForCompare,
  type MeasureForCompare,
} from "@/components/MesureCompareClient";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { DEFAULT_MACRO } from "@/lib/chiffrage/macro";
import {
  budgetAnnualizedSignedEur,
  citizenBudgetToOverlayV2,
  computeEmpreinteV2,
  computeSimulationDiffV2,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";
import { flattenMeasures } from "@/lib/derived";

export const dynamic = "force-dynamic";

// Écran 04 — Empreinte écologique v2 (Budget Vert 6 axes / 9 limites planétaires + Physique Étage 2).
// Fonctionne sur TOUS les programmes, sans score unique ni compensation entre axes.
export default async function EmpreintePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();
  const { program } = await requireProgramReadBySlug(slug);

  const citizenBudgets = await store.listCitizenBudgets(program.id);
  const macro = program.macroBudget ?? DEFAULT_MACRO;
  const macroV2 = macroLegacyToV2(macro);

  const officialInputs = programToCostingInputsV2(program);
  const officialEmpreinte = computeEmpreinteV2(officialInputs);

  const measureContexts = flattenMeasures(program);
  const contextById = new Map(measureContexts.map((mc) => [mc.measure.id, mc]));

  const citizenDiffs: CitizenEmpreinteDiffItem[] = citizenBudgets.map((cb) => {
    const overlay = citizenBudgetToOverlayV2(cb, macro.unite);
    const diff = computeSimulationDiffV2(officialInputs, overlay, macroV2);
    return {
      id: cb.id,
      title: cb.title,
      description: cb.description,
      diff,
    };
  });

  // Données pour la comparaison physique mesure par mesure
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
              / empreinte
            </div>
            <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold">
              Empreinte écologique
              <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs font-normal text-encre-muted">
                6 axes Budget Vert · 9 limites planétaires · aucun score unique
              </span>
            </h1>
          </div>
          <Link href={`/programme/${slug}/budget`} className="btn">
            ↔ Comparer au Budget
          </Link>
        </div>

        <div className="mt-4">
          <ProgramPagesNav slug={slug} active="empreinte" />
        </div>

        <div className="mt-6">
          <EmpreinteBudgetVertClient
            slug={slug}
            officialMeasures={officialInputs}
            officialEmpreinte={officialEmpreinte}
            citizenDiffs={citizenDiffs}
          />
        </div>

        {citizensForCompare.length > 0 && (
          <MesureCompareClient
            measures={measuresForCompare}
            citizens={citizensForCompare}
            defaultCapital="co2"
          />
        )}
      </main>
    </>
  );
}
