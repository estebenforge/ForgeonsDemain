import Link from "next/link";
import {
  BUDGET_VERT_AXES,
  formatSignedEur,
  type BudgetSummaryV2,
  type EmpreinteSummaryV2,
} from "@/lib/chiffrage/v2";
import { Label } from "./ui";

// Panneau « double chiffrage v2 » de la vue publique.
// € et écologie (6 axes Budget Vert) côte à côte mais JAMAIS fusionnés ni compensés ;
// aucun score unique.
export function DoubleChiffrage({
  slug,
  budget,
  empreinte,
}: {
  slug: string;
  budget: BudgetSummaryV2;
  empreinte: EmpreinteSummaryV2;
}) {
  const budgetRelevant =
    budget.coverage.estimatedCount + budget.coverage.unestimatedCount;
  const solde = budget.measuresNetBalance.annualizedAvgEur;
  const hasEstimated = budget.coverage.estimatedCount > 0;

  return (
    <div className="card p-5">
      <Label>Double chiffrage</Label>

      {/* Volet 1 : Budget (€) */}
      <div className="mt-3 border-b border-trait pb-3">
        <div className="flex items-baseline justify-between gap-2">
          <span className="text-sm text-encre-soft">Solde mesures (/an)</span>
          <Link
            href={`/programme/${slug}/budget`}
            className={`font-mono text-lg font-semibold tabular-nums hover:underline ${
              !hasEstimated
                ? "text-encre-muted"
                : solde < 0
                  ? "text-conteste"
                  : solde > 0
                    ? "text-capital-biodiv"
                    : "text-encre"
            }`}
          >
            {hasEstimated ? formatSignedEur(solde) : "Non chiffré"}
          </Link>
        </div>
        <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-[11px] text-encre-muted">
          <span>
            {budget.coverage.estimatedCount}/{budgetRelevant} budgétaires chiffrées
            {budget.coverage.nonBudgetaryCount > 0 &&
              ` · ${budget.coverage.nonBudgetaryCount} régl.`}
          </span>
          {budget.coverage.unestimatedCount > 0 && (
            <span className="text-conteste">
              {budget.coverage.unestimatedCount} non chiffrée
              {budget.coverage.unestimatedCount > 1 ? "s" : ""}
            </span>
          )}
        </div>
      </div>

      {/* Volet 2 : Budget Vert (6 axes séparés, jamais compensés) */}
      <div className="mt-3 space-y-2">
        <div className="text-[11px] font-medium text-encre-muted">
          Budget Vert — 6 axes (9 limites planétaires)
        </div>
        {BUDGET_VERT_AXES.map((axisId) => {
          const ax = empreinte.axes[axisId];
          const fav = ax.buckets.favorable.measureCount;
          const mix = ax.buckets.mixte.measureCount;
          const def = ax.buckets.defavorable.measureCount;
          const nev = ax.buckets.non_evalue.measureCount;
          const touched = fav + mix + def + nev > 0;

          return (
            <div key={axisId} className="flex items-center justify-between gap-2 text-xs">
              <span className="truncate text-encre-soft">{ax.shortLabel}</span>
              {!touched ? (
                <span className="font-mono text-[11px] text-encre-ghost">neutre</span>
              ) : (
                <div className="flex shrink-0 items-center gap-1 font-mono text-[10px]">
                  {fav > 0 && (
                    <span className="rounded bg-capital-biodiv/15 px-1.5 py-0.5 text-capital-biodiv">
                      +{fav} fav
                    </span>
                  )}
                  {mix > 0 && (
                    <span className="rounded bg-or-bg px-1.5 py-0.5 text-or">
                      ±{mix} mix
                    </span>
                  )}
                  {def > 0 && (
                    <span className="rounded bg-conteste-bg px-1.5 py-0.5 text-conteste">
                      −{def} déf
                    </span>
                  )}
                  {nev > 0 && (
                    <span className="rounded bg-creme-200 px-1.5 py-0.5 text-encre-muted">
                      ?{nev}
                    </span>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <p className="mt-4 text-xs text-encre-muted">
        6 axes séparés, sans compensation ni score unique.{" "}
        <Link href={`/programme/${slug}/empreinte`} className="underline">
          Voir l&apos;écologie →
        </Link>
      </p>
    </div>
  );
}
