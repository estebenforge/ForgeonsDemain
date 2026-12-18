"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import ecologieMethodoV2 from "../../methodologie/v2/ecologie.json";
import {
  BUDGET_VERT_AXES,
  formatCo2Tonnes,
  formatEauMm3,
  formatEur,
  formatSolsHa,
  type BudgetVertAxisId,
  type BudgetVertState,
  type EmpreinteSummaryV2,
  type MeasureCostingInputV2,
  type SimulationDiffV2,
} from "@/lib/chiffrage/v2";
import { safeHttpUrl } from "@/lib/validation";

export interface CitizenEmpreinteDiffItem {
  id: string;
  title: string;
  description?: string;
  diff: SimulationDiffV2;
}

const STATE_META: Record<
  BudgetVertState,
  { label: string; short: string; barBg: string; badgeCls: string }
> = {
  favorable: {
    label: "Favorable",
    short: "Fav.",
    barBg: "bg-capital-biodiv",
    badgeCls: "border-capital-biodiv/40 bg-capital-biodiv/15 text-capital-biodiv",
  },
  mixte: {
    label: "Mixte",
    short: "Mixte",
    barBg: "bg-or",
    badgeCls: "border-or-border bg-or-bg text-or",
  },
  defavorable: {
    label: "Défavorable",
    short: "Défav.",
    barBg: "bg-conteste",
    badgeCls: "border-conteste-border bg-conteste-bg text-conteste",
  },
  non_evalue: {
    label: "Non évalué",
    short: "Non év.",
    barBg: "bg-encre-ghost",
    badgeCls: "border-trait bg-creme-200 text-encre-muted",
  },
  neutre: {
    label: "Neutre",
    short: "Neutre",
    barBg: "bg-creme-300",
    badgeCls: "border-trait bg-creme-100 text-encre-ghost",
  },
};

const ACTIVE_STATES: BudgetVertState[] = [
  "favorable",
  "mixte",
  "defavorable",
  "non_evalue",
];

const BOUNDARY_LABELS = new Map(
  ecologieMethodoV2.planetaryBoundaries.map((b) => [b.id, b]),
);

const AXES_METHODO = new Map(
  ecologieMethodoV2.axes.map((a) => [a.id as BudgetVertAxisId, a]),
);

function formatMeasureBudgetBadge(m: MeasureCostingInputV2): string {
  if (m.budget.status === "non_chiffre") return "Budget non chiffré";
  if (m.budget.status === "sans_impact_budgetaire") return "Réglementaire (0 €)";
  const sign =
    m.budget.kind === "depense"
      ? "− "
      : m.budget.kind === "recette"
        ? "+ "
        : "⇄ ";
  const hor =
    m.budget.horizon === "annuel"
      ? "/an"
      : m.budget.horizon === "mandat"
        ? "/mandat"
        : ` (A${m.budget.yearOffset ?? 1})`;
  return `${sign}${formatEur(m.budget.amountEur, m.budget.displayUnit)}${hor}`;
}

export function EmpreinteBudgetVertClient({
  slug,
  officialMeasures,
  officialEmpreinte,
  citizenDiffs,
}: {
  slug: string;
  officialMeasures: MeasureCostingInputV2[];
  officialEmpreinte: EmpreinteSummaryV2;
  citizenDiffs: CitizenEmpreinteDiffItem[];
}) {
  const [displayMode, setDisplayMode] = useState<"both" | "eur" | "count">("both");
  const [expandedAxis, setExpandedAxis] = useState<BudgetVertAxisId | null>(null);
  const [selectedCitizenId, setSelectedCitizenId] = useState<string>(
    citizenDiffs[0]?.id ?? "",
  );

  const measuresById = useMemo(
    () => new Map(officialMeasures.map((m) => [m.measureId, m])),
    [officialMeasures],
  );

  const selectedCitizen = citizenDiffs.find((c) => c.id === selectedCitizenId);

  const totalTouchedAxes = BUDGET_VERT_AXES.filter(
    (id) => officialEmpreinte.axes[id].touchedMeasureCount > 0,
  ).length;

  return (
    <div className="space-y-8">
      {/* Bandeau méthodologique v2 */}
      <div className="rounded-card border border-trait bg-creme-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2 text-sm text-encre-soft">
              <span className="label">Budget Vert v2</span>
              <span>
                <b>6 axes environnementaux</b> alignés sur les <b>9 limites planétaires</b> (PLF
                Budget Vert / I4CE / Taxonomie UE).
              </span>
            </div>
            <p className="text-xs text-encre-muted">
              {officialEmpreinte.totalMeasures} mesure
              {officialEmpreinte.totalMeasures > 1 ? "s" : ""} analysée
              {officialEmpreinte.totalMeasures > 1 ? "s" : ""} · {totalTouchedAxes}/6 axes
              touchés. <b>Aucune compensation</b> entre axes et <b>aucune soustraction</b>{" "}
              entre mesures favorables et défavorables sur un même axe.
            </p>
          </div>

          {/* Toggle affichage €/an vs Nb mesures */}
          <div className="flex overflow-hidden rounded-lg border border-trait bg-surface text-xs">
            {(
              [
                ["both", "Vue complète"],
                ["eur", "Montants (€/an)"],
                ["count", "Nb mesures"],
              ] as const
            ).map(([k, label]) => (
              <button
                key={k}
                type="button"
                onClick={() => setDisplayMode(k)}
                className={`px-3 py-1.5 transition-colors ${
                  displayMode === k
                    ? "bg-encre text-creme-50"
                    : "text-encre-muted hover:bg-creme-100"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* ÉTAGE 1 — Matrice Budget Vert (6 axes indépendants) */}
      <section>
        <div className="mb-3 flex flex-wrap items-baseline justify-between gap-2">
          <div>
            <div className="label">Étage 1 — Matrice Budget Vert (6 axes non compensables)</div>
            <p className="mt-0.5 text-xs text-encre-muted">
              Une même mesure peut être favorable sur un axe et défavorable sur un autre : elle
              apparaît séparément sur chacun d&apos;eux.
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          {BUDGET_VERT_AXES.map((axisId) => {
            const axis = officialEmpreinte.axes[axisId];
            const meta = AXES_METHODO.get(axisId);
            const isExpanded = expandedAxis === axisId;

            // Volume max pour normaliser les barres SUR CET AXE UNIQUEMENT
            const maxEurOnAxis = Math.max(
              ...ACTIVE_STATES.map((st) => {
                const b = axis.buckets[st];
                return b.annualizedDepensesEur + b.annualizedRecettesEur + b.annualizedRedeploiementsEur;
              }),
              1,
            );
            const maxCountOnAxis = Math.max(
              ...ACTIVE_STATES.map((st) => axis.buckets[st].measureCount),
              1,
            );

            // Mesures touchant cet axe (état !== "neutre")
            const touchedItems = ACTIVE_STATES.flatMap((st) =>
              axis.buckets[st].measureIds
                .map((mId) => {
                  const m = measuresById.get(mId);
                  if (!m) return null;
                  return { state: st, measure: m, qual: m.ecologie.axes[axisId] };
                })
                .filter((x): x is NonNullable<typeof x> => x !== null),
            );

            return (
              <div key={axisId} className="card flex flex-col justify-between p-5">
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold leading-snug">{axis.label}</h2>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {axis.planetaryBoundaryIds.map((pbId) => {
                          const pb = BOUNDARY_LABELS.get(pbId);
                          if (!pb) return null;
                          return (
                            <span
                              key={pbId}
                              className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[10px] text-encre-muted"
                              title={`Limite planétaire : ${pb.label} (${pb.status})`}
                            >
                              {pb.status === "depassee" ? "● " : "○ "}
                              {pb.label}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                    <span className="shrink-0 rounded-full border border-trait bg-creme-100 px-2 py-0.5 font-mono text-[11px] text-encre-muted">
                      {axis.touchedMeasureCount} touchée{axis.touchedMeasureCount > 1 ? "s" : ""}
                    </span>
                  </div>

                  {/* Barres séparées Favorable / Mixte / Défavorable / Non évalué */}
                  <div className="mt-4 space-y-2.5">
                    {ACTIVE_STATES.map((st) => {
                      const b = axis.buckets[st];
                      const sm = STATE_META[st];
                      const totalEur =
                        b.annualizedDepensesEur +
                        b.annualizedRecettesEur +
                        b.annualizedRedeploiementsEur;
                      const barPct =
                        displayMode === "eur"
                          ? totalEur > 0
                            ? Math.max((totalEur / maxEurOnAxis) * 100, 4)
                            : 0
                          : b.measureCount > 0
                            ? Math.max((b.measureCount / maxCountOnAxis) * 100, 4)
                            : 0;

                      return (
                        <div key={st} className="space-y-1">
                          <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs">
                            <span className="font-medium text-encre-soft">{sm.label}</span>
                            <div className="flex flex-wrap items-center gap-2 font-mono text-[11px] tabular-nums">
                              {(displayMode === "both" || displayMode === "count") && (
                                <span className="text-encre">
                                  {b.measureCount} mesure{b.measureCount > 1 ? "s" : ""}
                                </span>
                              )}
                              {(displayMode === "both" || displayMode === "eur") && (
                                <span className="text-encre-muted">
                                  {b.annualizedDepensesEur > 0 &&
                                    `Dép. ${formatEur(b.annualizedDepensesEur)}/an`}
                                  {b.annualizedDepensesEur > 0 && b.annualizedRecettesEur > 0 && " · "}
                                  {b.annualizedRecettesEur > 0 &&
                                    `Rec. ${formatEur(b.annualizedRecettesEur)}/an`}
                                  {totalEur === 0 && "0 € chiffré"}
                                </span>
                              )}
                            </div>
                          </div>
                          <div className="h-2 w-full overflow-hidden rounded-full bg-creme-200">
                            <div
                              className={`h-full rounded-full transition-all ${sm.barBg}`}
                              style={{ width: `${barPct}%` }}
                            />
                          </div>
                          {(b.regulatoryMeasureCount > 0 ||
                            b.unestimatedBudgetMeasureCount > 0) && (
                            <div className="text-[10px] text-encre-ghost">
                              {b.regulatoryMeasureCount > 0 &&
                                `${b.regulatoryMeasureCount} réglementaire${b.regulatoryMeasureCount > 1 ? "s" : ""} (0 €)`}
                              {b.regulatoryMeasureCount > 0 &&
                                b.unestimatedBudgetMeasureCount > 0 &&
                                " · "}
                              {b.unestimatedBudgetMeasureCount > 0 &&
                                `${b.unestimatedBudgetMeasureCount} au budget non chiffré`}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Pied de carte + liste dépliable des mesures */}
                <div className="mt-4 border-t border-trait/70 pt-3">
                  <div className="flex items-center justify-between text-xs text-encre-muted">
                    <span>
                      Neutre sur cet axe : {axis.buckets.neutre.measureCount} mesure
                      {axis.buckets.neutre.measureCount > 1 ? "s" : ""}
                    </span>
                    {touchedItems.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => setExpandedAxis(isExpanded ? null : axisId)}
                        className="font-medium text-encre underline hover:opacity-80"
                      >
                        {isExpanded
                          ? "Masquer le détail"
                          : `Voir les ${touchedItems.length} mesure${touchedItems.length > 1 ? "s" : ""}`}
                      </button>
                    ) : (
                      <span className="text-encre-ghost">Aucune mesure qualifiée</span>
                    )}
                  </div>

                  {isExpanded && touchedItems.length > 0 && (
                    <div className="mt-3 space-y-2 border-t border-trait/60 pt-3">
                      {touchedItems.map(({ state, measure, qual }) => {
                        const sm = STATE_META[state];
                        const safeSrc = safeHttpUrl(qual?.sourceUrl);
                        return (
                          <div
                            key={`${axisId}-${measure.measureId}`}
                            className="rounded-lg border border-trait/70 bg-creme-100/50 p-2.5 text-xs"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div className="font-medium text-encre">{measure.title}</div>
                              <div className="flex items-center gap-1.5">
                                <span
                                  className={`rounded-full border px-2 py-0.5 text-[10px] font-medium ${sm.badgeCls}`}
                                >
                                  {sm.label}
                                </span>
                                <span className="font-mono text-[10px] text-encre-muted">
                                  {formatMeasureBudgetBadge(measure)}
                                </span>
                              </div>
                            </div>
                            {qual?.justification && (
                              <p className="mt-1 text-encre-soft">{qual.justification}</p>
                            )}
                            {safeSrc && (
                              <a
                                href={safeSrc}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="mt-1 inline-block text-[11px] text-encre-muted underline hover:text-encre"
                              >
                                Source ↗
                              </a>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}

                  {meta && !isExpanded && (
                    <p className="mt-2 text-[11px] text-encre-ghost">
                      Critère favorable : {meta.criteria.favorable}
                    </p>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-3 text-xs text-conteste">
          ⚠ Règle d&apos;or : jamais additionnés ni compensés — un impact favorable sur le Climat ne
          compense jamais un impact défavorable sur l&apos;Eau ou la Biodiversité &amp; Sols.
        </p>
      </section>

      {/* ÉTAGE 2 — 3 indicateurs physiques indépendants */}
      <section>
        <div className="mb-3">
          <div className="label">
            Étage 2 — Indicateurs physiques sourcés (optionnels, jamais additionnés entre eux)
          </div>
          <p className="mt-0.5 text-xs text-encre-muted">
            Chaque indicateur affiche séparément les réductions (−), les augmentations (+) et le
            taux de couverture des mesures concernées.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {(
            [
              {
                item: officialEmpreinte.physical.co2,
                color: "text-capital-co2",
                format: formatCo2Tonnes,
                desc: "< 0 = émissions évitées ou séquestrées",
              },
              {
                item: officialEmpreinte.physical.sols,
                color: "text-capital-sols",
                format: formatSolsHa,
                desc: "< 0 = renaturation / désartificialisation",
              },
              {
                item: officialEmpreinte.physical.eau,
                color: "text-capital-eau",
                format: formatEauMm3,
                desc: "< 0 = prélèvements évités ou économisés",
              },
            ] as const
          ).map(({ item, color, format, desc }) => {
            const covPct =
              item.coverageRatio === null ? null : Math.round(item.coverageRatio * 100);
            return (
              <div key={item.key} className="card p-5">
                <div className="flex items-start justify-between gap-2">
                  <div className="label">{item.label}</div>
                  <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 font-mono text-[10px] text-encre-muted">
                    {item.quantifiedCount}/{item.totalRelevantCount}
                    {covPct !== null ? ` (${covPct}%)` : ""}
                  </span>
                </div>

                <div className={`mt-2 text-2xl font-semibold tabular-nums ${color}`}>
                  {item.netTotal !== null ? format(item.netTotal) : "Non quantifié"}
                </div>

                {item.quantifiedCount > 0 ? (
                  <div className="mt-3 space-y-1 border-t border-trait/60 pt-2 text-xs">
                    <div className="flex justify-between">
                      <span className="text-encre-muted">Réductions (−)</span>
                      <span className="font-mono text-capital-biodiv">
                        {item.reductionsTotal < 0 ? format(item.reductionsTotal) : "0"}
                      </span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-encre-muted">Augmentations (+)</span>
                      <span className="font-mono text-conteste">
                        {item.augmentationsTotal > 0 ? format(item.augmentationsTotal) : "0"}
                      </span>
                    </div>
                  </div>
                ) : (
                  <p className="mt-2 text-xs text-encre-ghost">
                    Aucune mesure n&apos;a encore de quantification physique sourcée sur cet
                    indicateur (jamais affiché à 0 silencieux).
                  </p>
                )}

                <p className="mt-2 text-[11px] text-encre-ghost">{desc}</p>
              </div>
            );
          })}
        </div>
      </section>

      {/* Simulations citoyennes — Diff Budget Vert */}
      <section>
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="label">Simulations citoyennes — Diff Budget Vert</div>
            <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[10px] text-encre-muted">
              {citizenDiffs.length} simulation{citizenDiffs.length > 1 ? "s" : ""}
            </span>
          </div>
          <Link href={`/programme/${slug}/simuler`} className="btn px-3 py-1.5 text-xs">
            + Proposer une contre-évaluation
          </Link>
        </div>

        {citizenDiffs.length === 0 ? (
          <div className="card p-5 text-sm text-encre-muted">
            Aucune simulation citoyenne n&apos;a encore été publiée sur ce programme. Vous pouvez
            proposer une contre-qualification Budget Vert mesure par mesure sans modifier le
            programme officiel.
          </div>
        ) : (
          <div className="card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-encre-muted">Comparer l&apos;officiel avec :</span>
                <select
                  className="field text-sm"
                  value={selectedCitizenId}
                  onChange={(e) => setSelectedCitizenId(e.target.value)}
                >
                  {citizenDiffs.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.title} ({c.diff.reclassifiedMeasures.length} requalif.)
                    </option>
                  ))}
                </select>
              </div>
              {selectedCitizen && (
                <Link
                  href={`/programme/${slug}/simuler/${selectedCitizen.id}`}
                  className="btn px-3 py-1.5 text-xs"
                >
                  Ouvrir cette simulation →
                </Link>
              )}
            </div>

            {selectedCitizen && (
              <>
                {/* Glissements par axe */}
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {BUDGET_VERT_AXES.map((axisId) => {
                    const shifts = selectedCitizen.diff.axisShifts[axisId];
                    const axisLabel = officialEmpreinte.axes[axisId].shortLabel;
                    const nonZero = ACTIVE_STATES.filter(
                      (st) => shifts[st].measureCountDelta !== 0,
                    );
                    return (
                      <div
                        key={axisId}
                        className="rounded-lg border border-trait/80 bg-creme-100/50 p-3 text-xs"
                      >
                        <div className="font-medium text-encre">{axisLabel}</div>
                        {nonZero.length === 0 ? (
                          <div className="mt-1 text-encre-ghost">Identique à l&apos;officiel</div>
                        ) : (
                          <div className="mt-1.5 flex flex-wrap gap-1.5">
                            {nonZero.map((st) => {
                              const d = shifts[st].measureCountDelta;
                              return (
                                <span
                                  key={st}
                                  className={`rounded-full border px-2 py-0.5 font-mono text-[10px] ${STATE_META[st].badgeCls}`}
                                >
                                  {STATE_META[st].short} {d > 0 ? `+${d}` : d}
                                </span>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>

                {/* Tableau des mesures requalifiées */}
                {selectedCitizen.diff.reclassifiedMeasures.length > 0 ? (
                  <div className="overflow-x-auto rounded-lg border border-trait">
                    <table className="w-full text-xs">
                      <thead>
                        <tr className="label border-b border-trait bg-creme-100 text-left">
                          <th className="px-3 py-2 font-normal">Mesure requalifiée</th>
                          <th className="px-3 py-2 font-normal">Axe Budget Vert</th>
                          <th className="px-3 py-2 font-normal">Officiel</th>
                          <th className="px-3 py-2 font-normal">Simulation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedCitizen.diff.reclassifiedMeasures.map((r, i) => (
                          <tr
                            key={`${r.measureId}-${r.axisId}-${i}`}
                            className="border-b border-trait/50 last:border-0"
                          >
                            <td className="px-3 py-2 font-medium">{r.measureTitle}</td>
                            <td className="px-3 py-2 text-encre-muted">
                              {officialEmpreinte.axes[r.axisId].shortLabel}
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] ${STATE_META[r.from].badgeCls}`}
                              >
                                {STATE_META[r.from].label}
                              </span>
                            </td>
                            <td className="px-3 py-2">
                              <span
                                className={`rounded-full border px-2 py-0.5 text-[10px] ${STATE_META[r.to].badgeCls}`}
                              >
                                {STATE_META[r.to].label}
                              </span>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-xs text-encre-muted">
                    Cette simulation ne requalifie aucun axe Budget Vert par rapport à
                    l&apos;officiel (elle porte uniquement sur le budget ou les quantifications
                    physiques).
                  </p>
                )}
              </>
            )}
          </div>
        )}
      </section>
    </div>
  );
}
