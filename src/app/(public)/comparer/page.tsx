import type { Metadata } from "next";
import { SiteHeader } from "@/components/SiteHeader";
import { ComparerClient, type ComparableProgram } from "@/components/ComparerClient";
import { currentUserId } from "@/lib/auth/guards";
import { getStore } from "@/lib/db";
import {
  computeBudgetV2,
  computeEmpreinteV2,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";
import { computeMacroLoopV3 } from "@/lib/chiffrage/v3";
import { flattenMeasures } from "@/lib/derived";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Comparer les programmes — Forgeons Demain",
  description:
    "Recherche transversale par mot-clé et comparaison côte à côte (Budget, Bouclage macro et Budget Vert 6 axes).",
};

export default async function ComparerPage() {
  const store = getStore();
  const userId = await currentUserId();
  const allPrograms = await store.listPrograms();

  // Programmes publics + brouillons privés accessibles par l'utilisateur connecté
  const accessible = (
    await Promise.all(
      allPrograms.map(async (p) => {
        if (p.visibility === "public") return p;
        if (!userId) return null;
        const role = await store.getRole(p.id, userId);
        return role !== null || p.ownerId === userId ? p : null;
      }),
    )
  ).filter((p): p is NonNullable<typeof p> => p !== null);

  const items: ComparableProgram[] = accessible.map((p) => {
    const inputs = programToCostingInputsV2(p);
    const budgetV2 = computeBudgetV2(inputs, macroLegacyToV2(p.macroBudget));
    const empreinteV2 = computeEmpreinteV2(inputs);
    const relations = flattenMeasures(p).flatMap((mc) => mc.measure.relations ?? []);
    const macroV3 = computeMacroLoopV3(inputs, undefined, relations);

    return {
      id: p.id,
      slug: p.slug,
      title: p.title,
      visibility: p.visibility,
      version: p.version,
      blocsCount: p.blocs.length,
      measuresCount: inputs.length,
      coverageRatio: budgetV2.coverage.coverageRatio,
      depensesAnnEur: budgetV2.depenses.annualizedAvgEur,
      recettesAnnEur: budgetV2.recettes.annualizedAvgEur,
      soldeStatiqueAnnEur: budgetV2.measuresNetBalance.annualizedAvgEur,
      deficit2031Pct: macroV3.endYear.deficitPctPib,
      dette2031Pct: macroV3.endYear.dettePctPib,
      ecoAxes: Object.values(empreinteV2.axes).map((a) => ({
        axis: a.axisId,
        label: a.label,
        favorable: a.buckets.favorable.measureCount,
        mixte: a.buckets.mixte.measureCount,
        defavorable: a.buckets.defavorable.measureCount,
      })),
      measures: flattenMeasures(p).map((mc) => ({
        id: mc.measure.id,
        title: mc.measure.title,
        blocTitle: mc.bloc.title,
      })),
    };
  });

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6">
          <div className="label">Analyse comparée</div>
          <h1 className="mt-1 text-2xl font-semibold">
            Comparer les programmes &amp; recherche transversale
          </h1>
          <p className="mt-1 text-sm text-encre-muted">
            Sélectionnez jusqu&apos;à 3 programmes pour comparer leurs équilibres
            budgétaires, leur trajectoire macro 2031, leur empreinte Budget Vert (6 axes
            non compensables) et leurs mesures par mot-clé.
          </p>
        </div>

        <ComparerClient programs={items} />
      </main>
    </>
  );
}
