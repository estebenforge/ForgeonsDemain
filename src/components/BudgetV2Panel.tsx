"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { BudgetUnite, MacroBudget } from "@/types";
import {
  computeBudgetV2,
  formatEur,
  formatSignedEur,
  macroLegacyToV2,
  type MeasureCostingInputV2,
} from "@/lib/chiffrage/v2";
import { saveMacroBudgetAction } from "@/app/(app)/editeur/[programId]/actions";

const UNITES: BudgetUnite[] = ["€", "k€", "M€", "Md€"];
const PERIODES = [1, 2, 3, 5, 10];

export function BudgetV2Panel({
  slug,
  programId,
  measures,
  initialMacro,
  unestimatedMeasures,
}: {
  slug: string;
  programId: string;
  measures: MeasureCostingInputV2[];
  initialMacro: MacroBudget;
  unestimatedMeasures: { id: string; title: string; blocTitle: string }[];
}) {
  const [macro, setMacro] = useState<MacroBudget>(initialMacro);
  const [effetRetourActif, setEffetRetourActif] = useState(false);
  const [viewMode, setViewMode] = useState<"annualized" | "mandat">("annualized");
  const [showUnestimated, setShowUnestimated] = useState(false);

  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    fetch(`/api/my-role?programId=${encodeURIComponent(programId)}`)
      .then((r) => r.json())
      .then((d) => setCanEdit(d?.role === "proprietaire" || d?.role === "collaborateur"))
      .catch(() => setCanEdit(false));
  }, [programId]);

  const summary = useMemo(() => {
    const macroV2 = macroLegacyToV2(macro);
    return computeBudgetV2(measures, {
      ...(macroV2 ?? {}),
      effetRetourActif,
    });
  }, [measures, macro, effetRetourActif]);

  const isMandat = viewMode === "mandat";
  const periodLabel = isMandat ? `${summary.mandatYears} ans` : "an";
  const prefUnit = macro.unite;

  const depVal = isMandat ? summary.depenses.mandatEur : summary.depenses.annualizedAvgEur;
  const depMin = isMandat ? summary.depenses.mandatMinEur : summary.depenses.annualizedMinEur;
  const depMax = isMandat ? summary.depenses.mandatMaxEur : summary.depenses.annualizedMaxEur;

  const recVal = isMandat ? summary.recettes.mandatEur : summary.recettes.annualizedAvgEur;
  const recMin = isMandat ? summary.recettes.mandatMinEur : summary.recettes.annualizedMinEur;
  const recMax = isMandat ? summary.recettes.mandatMaxEur : summary.recettes.annualizedMaxEur;

  const redVal = isMandat
    ? summary.redeploiements.mandatEur
    : summary.redeploiements.annualizedAvgEur;

  const netVal = isMandat
    ? summary.measuresNetBalance.mandatEur
    : summary.measuresNetBalance.annualizedAvgEur;
  const netMin = isMandat
    ? summary.measuresNetBalance.mandatMinEur
    : summary.measuresNetBalance.annualizedMinEur;
  const netMax = isMandat
    ? summary.measuresNetBalance.mandatMaxEur
    : summary.measuresNetBalance.annualizedMaxEur;

  const retourVal = isMandat
    ? summary.effetRetour.mandatEur
    : summary.effetRetour.annualizedEur;

  const maxAbsTraj = Math.max(
    ...summary.macroProjection.trajectoire.map((t) => Math.abs(t.soldeEur)),
    1,
  );

  const budgetRelevantTotal =
    summary.coverage.estimatedCount + summary.coverage.unestimatedCount;
  const coveragePct =
    summary.coverage.coverageRatio === null
      ? null
      : Math.round(summary.coverage.coverageRatio * 100);

  function set<K extends keyof MacroBudget>(k: K, v: MacroBudget[K]) {
    setMacro((m) => ({ ...m, [k]: v }));
    setSaved(false);
  }

  function save() {
    startTransition(async () => {
      await saveMacroBudgetAction({ programId, slug, macroBudget: macro });
      setSaved(true);
      setEditing(false);
    });
  }

  return (
    <div className="space-y-6">
      {/* Bandeau méthodologie & couverture budgétaire explicite */}
      <div className="rounded-card border border-trait bg-creme-100 p-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2 text-sm text-encre-soft">
            <span className="label">Couverture budgétaire</span>
            <span className="font-medium text-encre">
              {summary.coverage.estimatedCount} / {budgetRelevantTotal} mesure
              {budgetRelevantTotal > 1 ? "s" : ""} budgétaire
              {budgetRelevantTotal > 1 ? "s" : ""} chiffrée
              {summary.coverage.estimatedCount > 1 ? "s" : ""}
              {coveragePct !== null ? ` (${coveragePct} %)` : ""}
            </span>
            <span className="text-encre-ghost">·</span>
            <span className="text-xs text-encre-muted">
              {summary.coverage.nonBudgetaryCount} réglementaire
              {summary.coverage.nonBudgetaryCount > 1 ? "s" : ""} (0 €)
            </span>
          </div>

          <div className="flex items-center gap-2">
            <div className="flex overflow-hidden rounded-lg border border-trait bg-surface text-xs">
              <button
                type="button"
                onClick={() => setViewMode("annualized")}
                className={`px-3 py-1 transition-colors ${
                  !isMandat
                    ? "bg-encre text-creme-50"
                    : "text-encre-muted hover:bg-creme-100"
                }`}
              >
                Annualisé (/an)
              </button>
              <button
                type="button"
                onClick={() => setViewMode("mandat")}
                className={`px-3 py-1 transition-colors ${
                  isMandat
                    ? "bg-encre text-creme-50"
                    : "text-encre-muted hover:bg-creme-100"
                }`}
              >
                Cumulé mandat ({summary.mandatYears} ans)
              </button>
            </div>
          </div>
        </div>

        {/* Alerte explicite sur les mesures non chiffrées (jamais silencieusement 0 €) */}
        {summary.coverage.unestimatedCount > 0 && (
          <div className="mt-3 rounded-lg border border-conteste-border bg-conteste-bg/40 px-3 py-2 text-xs text-conteste">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span>
                ⚠{" "}
                <b>
                  {summary.coverage.unestimatedCount} mesure
                  {summary.coverage.unestimatedCount > 1 ? "s" : ""} non encore chiffrée
                  {summary.coverage.unestimatedCount > 1 ? "s" : ""}
                </b>{" "}
                — exclue{summary.coverage.unestimatedCount > 1 ? "s" : ""} des totaux (jamais
                comptées à 0 €).
              </span>
              <button
                type="button"
                onClick={() => setShowUnestimated((v) => !v)}
                className="underline hover:opacity-80"
              >
                {showUnestimated ? "Masquer la liste" : "Voir la liste"}
              </button>
            </div>
            {showUnestimated && (
              <ul className="mt-2 space-y-1 border-t border-conteste-border/40 pt-2 text-encre-soft">
                {unestimatedMeasures.map((m) => (
                  <li key={m.id} className="flex items-baseline justify-between gap-2">
                    <span>{m.title}</span>
                    <span className="text-[10px] text-encre-ghost">{m.blocTitle}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      {/* 4 cartes de synthèse budgétaire v2 */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="card p-5">
          <div className="label">Dépenses nouvelles ({periodLabel})</div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-conteste">
            {depVal > 0 ? `− ${formatEur(depVal)}` : `0 ${prefUnit}`}
          </div>
          {summary.hasUncertaintyRange && (depMin !== depVal || depMax !== depVal) && (
            <div className="mt-1 font-mono text-[11px] text-encre-muted">
              Fourchette : {formatEur(depMin)} à {formatEur(depMax)}
            </div>
          )}
          <div className="mt-1 text-[11px] text-encre-ghost">
            {summary.depenses.measureCount} mesure{summary.depenses.measureCount > 1 ? "s" : ""}
            {summary.depenses.ponctuelTotalEur > 0 &&
              ` · dont ${formatEur(summary.depenses.ponctuelTotalEur)} ponctuel`}
          </div>
        </div>

        <div className="card p-5">
          <div className="label">Recettes nouvelles ({periodLabel})</div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-capital-biodiv">
            {recVal > 0 ? `+ ${formatEur(recVal)}` : `0 ${prefUnit}`}
          </div>
          {summary.hasUncertaintyRange && (recMin !== recVal || recMax !== recVal) && (
            <div className="mt-1 font-mono text-[11px] text-encre-muted">
              Fourchette : {formatEur(recMin)} à {formatEur(recMax)}
            </div>
          )}
          <div className="mt-1 text-[11px] text-encre-ghost">
            {summary.recettes.measureCount} mesure{summary.recettes.measureCount > 1 ? "s" : ""}
            {summary.recettes.ponctuelTotalEur > 0 &&
              ` · dont ${formatEur(summary.recettes.ponctuelTotalEur)} ponctuel`}
          </div>
        </div>

        <div className="card p-5">
          <div className="label">Redéploiements ({periodLabel})</div>
          <div className="mt-2 text-2xl font-semibold tabular-nums text-encre-soft">
            {redVal > 0 ? formatEur(redVal) : `0 ${prefUnit}`}
          </div>
          <div className="mt-1 text-[11px] text-encre-ghost">
            {summary.redeploiements.measureCount} mesure
            {summary.redeploiements.measureCount > 1 ? "s" : ""} · impact neutre sur le solde
          </div>
        </div>

        <div className="card border-encre-muted p-5">
          <div className="label">Solde net mesures ({periodLabel})</div>
          <div
            className={`mt-2 text-2xl font-semibold tabular-nums ${
              netVal < 0
                ? "text-conteste"
                : netVal > 0
                  ? "text-capital-biodiv"
                  : "text-encre"
            }`}
          >
            {formatSignedEur(netVal)}
          </div>
          {summary.hasUncertaintyRange && (netMin !== netVal || netMax !== netVal) && (
            <div className="mt-1 font-mono text-[11px] text-encre-muted">
              Enveloppe : {formatSignedEur(netMin)} à {formatSignedEur(netMax)}
            </div>
          )}
          {summary.effetRetour.actif && (
            <div className="mt-1.5 border-t border-trait pt-1.5 text-[11px] text-encre-soft">
              Effet de retour (ligne séparée) :{" "}
              <span className="font-mono font-medium">{formatSignedEur(retourVal)}</span>
            </div>
          )}
          <div className="mt-1 text-[11px] text-encre-ghost">
            Recettes − dépenses (euros normalisés)
          </div>
        </div>
      </div>

      {/* Trajectoire 5 ans + Paramètres macro */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <div className="card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="label">
                Trajectoire macro-budgétaire ({summary.macroProjection.hypotheses.periodeAnnees} an
                {summary.macroProjection.hypotheses.periodeAnnees > 1 ? "s" : ""})
              </div>
              <p className="mt-0.5 text-xs text-encre-muted">
                Solde cumulé sur la période :{" "}
                <b className="font-mono text-encre">
                  {formatSignedEur(summary.macroProjection.soldeCumuleEur, prefUnit)}
                </b>
              </p>
            </div>
            <label className="flex cursor-pointer items-center gap-1.5 text-xs text-encre-muted">
              <input
                type="checkbox"
                checked={effetRetourActif}
                onChange={(e) => setEffetRetourActif(e.target.checked)}
              />
              Afficher l&apos;effet de retour (opt-in)
            </label>
          </div>

          {/* Barres annuelles */}
          <div className="mt-4 flex h-36 items-end gap-3">
            {summary.macroProjection.trajectoire.map((t) => {
              const height = (Math.abs(t.soldeEur) / maxAbsTraj) * 100;
              const negative = t.soldeEur < 0;
              const hasSpike = t.ponctuelNetEur !== 0;
              return (
                <div key={t.yearIndex} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-28 w-full items-end justify-center">
                    <div
                      className={`w-8 rounded-t transition-all ${
                        negative ? "bg-conteste" : "bg-capital-biodiv"
                      } ${hasSpike ? "ring-2 ring-or ring-offset-1" : ""}`}
                      style={{ height: `${Math.max(height, 5)}%` }}
                      title={`${t.calendarYear} : ${formatSignedEur(t.soldeEur, prefUnit)}${
                        hasSpike
                          ? ` (dont ponctuel ${formatSignedEur(t.ponctuelNetEur)})`
                          : ""
                      }`}
                    />
                  </div>
                  <span className="text-[11px] text-encre-muted">
                    {t.calendarYear}
                    {hasSpike ? " ★" : ""}
                  </span>
                </div>
              );
            })}
          </div>

          {/* Tableau annuel détaillé */}
          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="label border-b border-trait text-left">
                  <th className="py-1.5 font-normal">Année</th>
                  <th className="py-1.5 text-right font-normal">Recettes</th>
                  <th className="py-1.5 text-right font-normal">Dépenses</th>
                  <th className="py-1.5 text-right font-normal">Dont ponctuel</th>
                  {effetRetourActif && (
                    <th className="py-1.5 text-right font-normal">Effet retour</th>
                  )}
                  <th className="py-1.5 text-right font-normal">Solde</th>
                </tr>
              </thead>
              <tbody>
                {summary.macroProjection.trajectoire.map((t) => (
                  <tr key={t.yearIndex} className="border-b border-trait/50 last:border-0">
                    <td className="py-1.5 font-medium">
                      A{t.yearIndex} ({t.calendarYear})
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      {formatEur(t.recettesEur, prefUnit)}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums">
                      {formatEur(t.depensesEur, prefUnit)}
                    </td>
                    <td className="py-1.5 text-right font-mono tabular-nums text-encre-muted">
                      {t.ponctuelNetEur !== 0 ? formatSignedEur(t.ponctuelNetEur) : "—"}
                    </td>
                    {effetRetourActif && (
                      <td className="py-1.5 text-right font-mono tabular-nums text-encre-muted">
                        {t.effetRetourEur !== 0 ? formatSignedEur(t.effetRetourEur) : "—"}
                      </td>
                    )}
                    <td
                      className={`py-1.5 text-right font-mono font-medium tabular-nums ${
                        t.soldeEur < 0 ? "text-conteste" : "text-capital-biodiv"
                      }`}
                    >
                      {formatSignedEur(t.soldeEur, prefUnit)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <p className="mt-3 text-xs text-encre-muted">
            Moteur déterministe v2 : toutes les unités (€, k€, M€, Md€) sont converties en euros
            canoniques avant agrégation. Les pics ponctuels (★) sont affectés à leur année exacte.
          </p>
        </div>

        {/* Paramètres macro */}
        <aside className="card p-5">
          <div className="flex items-center justify-between">
            <div className="label">Hypothèses macro</div>
            {canEdit && !editing && (
              <button className="btn px-2 py-1 text-xs" onClick={() => setEditing(true)}>
                ✎ Modifier
              </button>
            )}
          </div>

          {!editing ? (
            <ul className="mt-3 space-y-1.5 text-sm text-encre-soft">
              <li>
                Dépenses de réf. · <b>{macro.depensesReference.toLocaleString("fr-FR")} {prefUnit}/an</b>
              </li>
              <li>
                Recettes de réf. · <b>{macro.recettesReference.toLocaleString("fr-FR")} {prefUnit}/an</b>
              </li>
              <li>
                Inflation · <b>{(macro.inflation * 100).toFixed(1)} %/an</b>
              </li>
              <li>
                Croissance · <b>{(macro.croissance * 100).toFixed(1)} %/an</b>
              </li>
              <li>
                Période · <b>{macro.periodeAnnees} an{macro.periodeAnnees > 1 ? "s" : ""}</b>
              </li>
              <li>
                Unité d&apos;affichage · <b>{macro.unite}</b>
              </li>
              {saved && <li className="text-verifie">✓ Enregistré</li>}
              {!canEdit && (
                <li className="pt-2 text-xs text-encre-muted">
                  Hypothèses du programme — vous pouvez tester d&apos;autres hypothèses via une
                  simulation citoyenne.
                </li>
              )}
            </ul>
          ) : (
            <div className="mt-3 space-y-3 text-sm">
              <Field label={`Dépenses de référence (${prefUnit}/an)`}>
                <input
                  type="number"
                  className="field"
                  value={macro.depensesReference}
                  onChange={(e) => set("depensesReference", Number(e.target.value))}
                />
              </Field>
              <Field label={`Recettes de référence (${prefUnit}/an)`}>
                <input
                  type="number"
                  className="field"
                  value={macro.recettesReference}
                  onChange={(e) => set("recettesReference", Number(e.target.value))}
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Inflation %/an">
                  <input
                    type="number"
                    step="0.1"
                    className="field"
                    value={+(macro.inflation * 100).toFixed(2)}
                    onChange={(e) => set("inflation", Number(e.target.value) / 100)}
                  />
                </Field>
                <Field label="Croissance %/an">
                  <input
                    type="number"
                    step="0.1"
                    className="field"
                    value={+(macro.croissance * 100).toFixed(2)}
                    onChange={(e) => set("croissance", Number(e.target.value) / 100)}
                  />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Période">
                  <select
                    className="field"
                    value={macro.periodeAnnees}
                    onChange={(e) => set("periodeAnnees", Number(e.target.value))}
                  >
                    {PERIODES.map((p) => (
                      <option key={p} value={p}>
                        {p} an{p > 1 ? "s" : ""}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Unité">
                  <select
                    className="field"
                    value={macro.unite}
                    onChange={(e) => set("unite", e.target.value as BudgetUnite)}
                  >
                    {UNITES.map((x) => (
                      <option key={x} value={x}>
                        {x}
                      </option>
                    ))}
                  </select>
                </Field>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button
                  className="btn px-3 py-1.5 text-xs"
                  onClick={() => {
                    setMacro(initialMacro);
                    setEditing(false);
                  }}
                >
                  Annuler
                </button>
                <button
                  className="btn btn-primary px-3 py-1.5 text-xs"
                  onClick={save}
                  disabled={pending}
                >
                  {pending ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>

      {/* Ventilation par bloc */}
      {summary.byBloc.length > 0 && (
        <div className="card overflow-hidden p-5">
          <div className="label mb-3">Ventilation budgétaire par bloc (annualisé /an)</div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="label border-b border-trait text-left">
                  <th className="py-2 font-normal">Bloc</th>
                  <th className="py-2 text-right font-normal">Chiffrées</th>
                  <th className="py-2 text-right font-normal">Non chiffrées</th>
                  <th className="py-2 text-right font-normal">Dépenses</th>
                  <th className="py-2 text-right font-normal">Recettes</th>
                  <th className="py-2 text-right font-normal">Redéploiements</th>
                </tr>
              </thead>
              <tbody>
                {summary.byBloc.map((b) => (
                  <tr key={b.blocId} className="border-b border-trait/50 last:border-0">
                    <td className="py-2.5 font-medium">{b.blocTitle}</td>
                    <td className="py-2.5 text-right font-mono text-xs text-encre-muted">
                      {b.estimatedCount}
                      {b.nonBudgetaryCount > 0 && ` (+${b.nonBudgetaryCount} régl.)`}
                    </td>
                    <td className="py-2.5 text-right font-mono text-xs">
                      {b.unestimatedCount > 0 ? (
                        <span className="text-conteste">{b.unestimatedCount}</span>
                      ) : (
                        <span className="text-encre-ghost">0</span>
                      )}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-conteste">
                      {b.depensesAnnualizedEur > 0
                        ? `− ${formatEur(b.depensesAnnualizedEur)}`
                        : "—"}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-capital-biodiv">
                      {b.recettesAnnualizedEur > 0
                        ? `+ ${formatEur(b.recettesAnnualizedEur)}`
                        : "—"}
                    </td>
                    <td className="py-2.5 text-right font-mono tabular-nums text-encre-muted">
                      {b.redeploiementsAnnualizedEur > 0
                        ? formatEur(b.redeploiementsAnnualizedEur)
                        : "—"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-1">{label}</div>
      {children}
    </div>
  );
}
