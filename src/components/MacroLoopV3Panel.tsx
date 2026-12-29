"use client";

import { useMemo, useState } from "react";
import {
  computeMacroLoopV3,
  defaultMacroParamsV3,
  MACRO_REGIME_META,
  macroLoopToCsv,
  type MacroLoopParamsV3,
  type MacroRegimeId,
} from "@/lib/chiffrage/v3";
import type { MeasureCostingInputV2, MeasureRelationItem } from "@/lib/chiffrage/v2";

function fmtMd(eur: number, signed = false): string {
  const md = eur / 1e9;
  const prefix = signed && md > 0 ? "+" : "";
  return `${prefix}${md.toFixed(1).replace(".", ",")} Md€`;
}

type ChartMode = "dette" | "deficit" | "croissance";

export function MacroLoopV3Panel({
  programTitle,
  inputs,
  relations,
}: {
  programTitle: string;
  inputs: MeasureCostingInputV2[];
  relations: MeasureRelationItem[];
}) {
  const [regime, setRegime] = useState<MacroRegimeId>("standard");
  const [params, setParams] = useState<MacroLoopParamsV3>(() =>
    defaultMacroParamsV3("standard"),
  );
  const [chartMode, setChartMode] = useState<ChartMode>("dette");
  const [showAtelier, setShowAtelier] = useState(false);
  const [showEquations, setShowEquations] = useState(false);

  const result = useMemo(
    () => computeMacroLoopV3(inputs, { ...params, regime }, relations),
    [inputs, params, regime, relations],
  );

  function selectRegime(next: MacroRegimeId) {
    setRegime(next);
    setParams(defaultMacroParamsV3(next));
  }

  function downloadFile(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const end = result.endYear;
  const deltaDetteVsBase = +(end.dettePctPib - end.baselineDettePctPib).toFixed(1);

  return (
    <section className="card space-y-5 p-5">
      {/* En-tête + sélecteur rapide de régime */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="label">Bouclage macroéconomique · méthodologie v3</div>
          <h2 className="mt-1 text-lg font-semibold">
            Trajectoire Finances publiques &amp; Dette (2027–2031)
          </h2>
          <p className="mt-0.5 text-xs text-encre-muted">
            Modèle semi-structurel déterministe (multiplicateurs Mésange/OFCE par canal,
            maturité dette 8,5 ans, OATi 10 %, contrainte d&apos;offre et montée en charge).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {(["standard", "tension", "rupture_monetaire"] as MacroRegimeId[]).map(
            (rId) => (
              <button
                key={rId}
                type="button"
                onClick={() => selectRegime(rId)}
                className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                  regime === rId
                    ? "border-encre bg-encre text-creme-50"
                    : "border-trait bg-creme-50 text-encre-soft hover:border-encre-muted"
                }`}
              >
                {rId === "standard"
                  ? "Standard (Euro)"
                  : rId === "tension"
                    ? "Tension (+150 pb)"
                    : "Rupture monétaire"}
              </button>
            ),
          )}
        </div>
      </div>

      {/* Niveau 2 : 4 KPIs synthétiques */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-card border border-trait bg-creme-50 p-3.5">
          <div className="text-[11px] text-encre-muted">Solde statique (moy. 5 ans)</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${
              result.staticAvgAnnualBalanceEur >= 0 ? "text-verifie" : "text-conteste"
            }`}
          >
            {fmtMd(result.staticAvgAnnualBalanceEur, true)}/an
          </div>
          <div className="mt-1 text-[11px] text-encre-soft">
            Rythme An 6+ :{" "}
            <span className="font-mono font-medium">
              {fmtMd(result.cruiseNetBalanceEur, true)}/an
            </span>
          </div>
        </div>

        <div className="rounded-card border border-trait bg-creme-50 p-3.5">
          <div className="text-[11px] text-encre-muted">Effet du bouclage macro</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${
              result.bouclageNetEffectAvgAnnualEur >= 0 ? "text-verifie" : "text-conteste"
            }`}
          >
            {fmtMd(result.bouclageNetEffectAvgAnnualEur, true)}/an
          </div>
          <div className="mt-1 text-[11px] text-encre-soft">
            Retours fiscaux − charge d&apos;intérêts
          </div>
        </div>

        <div className="rounded-card border border-trait bg-creme-50 p-3.5">
          <div className="text-[11px] text-encre-muted">Solde public / PIB (2031)</div>
          <div
            className={`mt-1 font-mono text-xl font-semibold ${
              end.deficitPctPib >= -3 ? "text-verifie" : "text-conteste"
            }`}
          >
            {end.deficitPctPib > 0 ? "+" : ""}
            {end.deficitPctPib.toFixed(1).replace(".", ",")} %
          </div>
          <div className="mt-1 text-[11px] text-encre-soft">
            Fourchette : {end.deficitPctPibMax.toFixed(1)} % à{" "}
            {end.deficitPctPibMin.toFixed(1)} %
          </div>
        </div>

        <div className="rounded-card border border-trait bg-creme-50 p-3.5">
          <div className="text-[11px] text-encre-muted">Dette brute / PIB (2031)</div>
          <div className="mt-1 font-mono text-xl font-semibold text-encre">
            {end.dettePctPib.toFixed(1).replace(".", ",")} %
          </div>
          <div className="mt-1 text-[11px] text-encre-soft">
            vs tendanciel ({end.baselineDettePctPib.toFixed(1)} %) :{" "}
            <span
              className={`font-mono font-medium ${
                deltaDetteVsBase <= 0 ? "text-verifie" : "text-conteste"
              }`}
            >
              {deltaDetteVsBase > 0 ? "+" : ""}
              {deltaDetteVsBase.toFixed(1)} pt
            </span>
          </div>
        </div>
      </div>

      {/* Graphique SVG trajectoire 2027–2031 avec cône d'incertitude */}
      <div className="rounded-card border border-trait bg-surface p-4">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {(
              [
                ["dette", "Dette / PIB (%)"],
                ["deficit", "Solde public / PIB (%)"],
                ["croissance", "PIB réel & Inflation (%)"],
              ] as [ChartMode, string][]
            ).map(([m, label]) => (
              <button
                key={m}
                type="button"
                onClick={() => setChartMode(m)}
                className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                  chartMode === m
                    ? "bg-encre text-creme-50"
                    : "bg-creme-100 text-encre-soft hover:text-encre"
                }`}
              >
                {label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-3 text-[11px] text-encre-muted">
            <span className="flex items-center gap-1">
              <span className="inline-block h-0.5 w-4 bg-encre" /> Programme
            </span>
            <span className="flex items-center gap-1">
              <span className="inline-block h-0.5 w-4 border-t border-dashed border-encre-muted" />{" "}
              Tendanciel
            </span>
            {chartMode !== "croissance" && (
              <span className="flex items-center gap-1">
                <span className="inline-block h-2.5 w-3 rounded-sm bg-or/20" /> Cône min–max
              </span>
            )}
          </div>
        </div>

        <TrajectorySvg years={result.years} mode={chartMode} />

        {/* Tableau annuel synthétique */}
        <div className="mt-4 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-trait text-[11px] text-encre-muted">
                <th className="py-1.5 pr-3">Année</th>
                <th className="px-2 py-1.5 text-right">Mesures (stat.)</th>
                <th className="px-2 py-1.5 text-right">Retour fiscal</th>
                <th className="px-2 py-1.5 text-right">Δ Intérêts</th>
                <th className="px-2 py-1.5 text-right">PIB réel</th>
                <th className="px-2 py-1.5 text-right">Inflation</th>
                <th className="px-2 py-1.5 text-right">Solde / PIB</th>
                <th className="pl-2 py-1.5 text-right">Dette / PIB</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-trait/60 font-mono">
              {result.years.map((y) => (
                <tr key={y.calendarYear}>
                  <td className="py-1.5 pr-3 font-sans font-medium">{y.calendarYear}</td>
                  <td className="px-2 py-1.5 text-right">
                    {fmtMd(y.soldeStatiqueMesuresEur, true)}
                  </td>
                  <td className="px-2 py-1.5 text-right text-verifie">
                    {fmtMd(y.effetRetourFiscalEur, true)}
                  </td>
                  <td className="px-2 py-1.5 text-right text-conteste">
                    {y.deltaChargeInteretsEur > 0
                      ? `-${(y.deltaChargeInteretsEur / 1e9).toFixed(1).replace(".", ",")} Md€`
                      : "0,0 Md€"}
                  </td>
                  <td className="px-2 py-1.5 text-right">{y.croissanceReellePct.toFixed(1)} %</td>
                  <td className="px-2 py-1.5 text-right">{y.inflationPct.toFixed(1)} %</td>
                  <td className="px-2 py-1.5 text-right">
                    {y.deficitPctPib > 0 ? "+" : ""}
                    {y.deficitPctPib.toFixed(1)} %
                  </td>
                  <td className="pl-2 py-1.5 text-right font-semibold">
                    {y.dettePctPib.toFixed(1)} %
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Ventilation par sphère publique (État / Sécu / Collectivités) + Actifs publics */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {result.bySphere.map((s) => (
          <div
            key={s.sphere}
            className={`rounded-card border p-3.5 ${
              s.goldenRuleWarning
                ? "border-or-border bg-or-bg/30"
                : "border-trait bg-creme-50"
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-encre">{s.label}</span>
              <span className="text-[11px] text-encre-muted">{s.measureCount} mes.</span>
            </div>
            <div
              className={`mt-1 font-mono text-base font-semibold ${
                s.soldeAnnEur >= 0 ? "text-verifie" : "text-conteste"
              }`}
            >
              {fmtMd(s.soldeAnnEur, true)}/an
            </div>
            <div className="mt-1 flex justify-between text-[11px] text-encre-muted">
              <span>Dép. {fmtMd(s.depensesAnnEur)}</span>
              <span>Rec. {fmtMd(s.recettesAnnEur)}</span>
            </div>
            {s.goldenRuleWarning && (
              <p className="mt-1.5 text-[11px] text-or">
                ⚠ Règle d&apos;or : dotation État requise
              </p>
            )}
          </div>
        ))}
      </div>

      {/* Alertes de cohérence macro */}
      {result.alerts.length > 0 && (
        <div className="space-y-2 rounded-card border border-trait bg-creme-100/70 p-4">
          <div className="label">Alertes de cohérence macroéconomique</div>
          <div className="space-y-2">
            {result.alerts.map((a) => (
              <div
                key={a.id}
                className={`rounded border px-3 py-2 text-xs ${
                  a.severity === "critical"
                    ? "border-conteste-border bg-conteste-bg/40 text-encre"
                    : a.severity === "warning"
                      ? "border-or-border bg-or-bg/30 text-encre"
                      : "border-trait bg-surface text-encre-soft"
                }`}
              >
                <div className="font-semibold">{a.title}</div>
                <p className="mt-0.5 text-[11px] text-encre-soft">{a.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Niveau 3 : Tiroir « Atelier Économiste » + Exports CSV / JSON */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-trait pt-3">
        <button
          type="button"
          onClick={() => setShowAtelier((v) => !v)}
          className="btn px-3 py-1.5 text-xs font-medium"
        >
          {showAtelier ? "▾ Masquer l'Atelier Économiste" : "▸ Ouvrir l'Atelier Économiste (hypothèses & multiplicateurs)"}
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() =>
              downloadFile(
                macroLoopToCsv(result),
                `bouclage-macro-${regime}.csv`,
                "text/csv;charset=utf-8",
              )
            }
            className="btn px-2.5 py-1 text-xs"
          >
            ⬇ Export CSV (Excel)
          </button>
          <button
            type="button"
            onClick={() =>
              downloadFile(
                JSON.stringify({ program: programTitle, ...result }, null, 2),
                `bouclage-macro-${regime}.json`,
                "application/json;charset=utf-8",
              )
            }
            className="btn px-2.5 py-1 text-xs"
          >
            ⬇ Export JSON
          </button>
        </div>
      </div>

      {showAtelier && (
        <div className="space-y-4 rounded-card border border-trait bg-creme-50 p-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-semibold text-encre">
                Paramètres du bouclage ({MACRO_REGIME_META[regime].label})
              </div>
              <p className="text-[11px] text-encre-muted">
                {MACRO_REGIME_META[regime].description}
              </p>
            </div>
            <button
              type="button"
              onClick={() => setParams(defaultMacroParamsV3(regime))}
              className="btn px-2.5 py-1 text-[11px]"
            >
              Réinitialiser v3
            </button>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <NumInput
              label="Croissance tendancielle (%)"
              value={+(params.croissanceReelleTendancielle * 100).toFixed(2)}
              step={0.1}
              onChange={(v) =>
                setParams((p) => ({ ...p, croissanceReelleTendancielle: v / 100 }))
              }
            />
            <NumInput
              label="Inflation tendancielle (%)"
              value={+(params.inflationTendancielle * 100).toFixed(2)}
              step={0.1}
              onChange={(v) =>
                setParams((p) => ({ ...p, inflationTendancielle: v / 100 }))
              }
            />
            <NumInput
              label="Taux OAT 10 ans base (%)"
              value={+(params.tauxOat10AnsBase * 100).toFixed(2)}
              step={0.1}
              onChange={(v) =>
                setParams((p) => ({ ...p, tauxOat10AnsBase: v / 100 }))
              }
            />
            <NumInput
              label="Échelle multiplicateurs (×)"
              value={+params.multiplierScale.toFixed(2)}
              step={0.05}
              onChange={(v) =>
                setParams((p) => ({ ...p, multiplierScale: Math.max(0.2, Math.min(2, v)) }))
              }
            />
            <NumInput
              label="Maturité dette (ans)"
              value={params.maturiteMoyenneDetteAnnees}
              step={0.5}
              onChange={(v) =>
                setParams((p) => ({
                  ...p,
                  maturiteMoyenneDetteAnnees: Math.max(1, v),
                }))
              }
            />
            <NumInput
              label="Part OAT indexées (%)"
              value={+(params.partDetteIndexeeInflation * 100).toFixed(1)}
              step={1}
              onChange={(v) =>
                setParams((p) => ({
                  ...p,
                  partDetteIndexeeInflation: Math.max(0, Math.min(1, v / 100)),
                }))
              }
            />
            <NumInput
              label="Élasticité recettes / PIB"
              value={params.elasticiteRecettesPibNominal}
              step={0.02}
              onChange={(v) =>
                setParams((p) => ({
                  ...p,
                  elasticiteRecettesPibNominal: Math.max(0.1, Math.min(0.8, v)),
                }))
              }
            />
            <NumInput
              label="Fuites importations (%)"
              value={+(params.tauxFuitesImportations * 100).toFixed(0)}
              step={2}
              onChange={(v) =>
                setParams((p) => ({
                  ...p,
                  tauxFuitesImportations: Math.max(0, Math.min(0.8, v / 100)),
                }))
              }
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-trait pt-3">
            <span className="text-[11px] text-encre-muted">
              Actifs publics / investissements cumulés (5 ans) :{" "}
              <b className="font-mono text-encre">
                {fmtMd(result.actifsPublicsCumulesEur)}
              </b>
            </span>
            <button
              type="button"
              onClick={() => setShowEquations((s) => !s)}
              className="text-[11px] text-encre-muted underline hover:text-encre"
            >
              {showEquations
                ? "Masquer les équations v3"
                : "Voir les 5 équations du modèle (methodologie/v3)"}
            </button>
          </div>

          {showEquations && (
            <div className="space-y-1 rounded border border-trait bg-surface p-3 font-mono text-[11px] text-encre-soft">
              <div>1. Impulsion_t = Σ_c (Dép_c,t − Rec_c,t) × Mult_c,t × Scale (amortie si &gt; 2,5 % PIB)</div>
              <div>2. Croissance_t = g_tend + 0,65 × ImpulsionEff_t + ChocRégime_t</div>
              <div>3. Inflation_t = π_tend + 0,8 × PassThrough_t + Surchauffe_t + Chocπ_t</div>
              <div>4. RetourFiscal_t = (PIB_prog,t − PIB_base,t) × ÉlasticitéPO (0,48)</div>
              <div>5. Dette_t = Dette_t−1 − SoldeTotal_t + OpérationsBilan_t (maturité 8,5 ans + OATi 10 %)</div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

function NumInput({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] text-encre-muted">{label}</span>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full rounded border border-trait bg-surface px-2 py-1 font-mono text-xs"
      />
    </label>
  );
}

function TrajectorySvg({
  years,
  mode,
}: {
  years: import("@/lib/chiffrage/v3").MacroYearPointV3[];
  mode: ChartMode;
}) {
  const W = 640;
  const H = 190;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const seriesProg = years.map((y) =>
    mode === "dette"
      ? y.dettePctPib
      : mode === "deficit"
        ? y.deficitPctPib
        : y.croissanceReellePct,
  );
  const seriesBase = years.map((y) =>
    mode === "dette"
      ? y.baselineDettePctPib
      : mode === "deficit"
        ? y.baselineDeficitPctPib
        : y.inflationPct,
  );
  const seriesMin = years.map((y) =>
    mode === "dette"
      ? y.dettePctPibMin
      : mode === "deficit"
        ? y.deficitPctPibMin
        : y.croissanceReellePct,
  );
  const seriesMax = years.map((y) =>
    mode === "dette"
      ? y.dettePctPibMax
      : mode === "deficit"
        ? y.deficitPctPibMax
        : y.inflationPct,
  );

  const allVals = [...seriesProg, ...seriesBase, ...seriesMin, ...seriesMax];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(1, rawMax - rawMin);
  const yMin = rawMin - span * 0.12;
  const yMax = rawMax + span * 0.12;

  const xAt = (i: number) =>
    padL + (years.length > 1 ? (i / (years.length - 1)) * plotW : plotW / 2);
  const yAt = (v: number) => padT + ((yMax - v) / (yMax - yMin)) * plotH;

  const toPath = (arr: number[]) =>
    arr.map((v, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`).join(" ");

  const conePoints =
    mode !== "croissance"
      ? [
          ...seriesMin.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`),
          ...seriesMax
            .slice()
            .reverse()
            .map((v, idx) => {
              const i = years.length - 1 - idx;
              return `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`;
            }),
        ].join(" ")
      : "";

  const ticks = [yMin, (yMin + yMax) / 2, yMax];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-48 w-full overflow-visible"
      role="img"
      aria-label="Trajectoire macroéconomique 2027-2031"
    >
      {ticks.map((tv, idx) => (
        <g key={idx}>
          <line
            x1={padL}
            y1={yAt(tv)}
            x2={W - padR}
            y2={yAt(tv)}
            stroke="currentColor"
            strokeOpacity={0.12}
          />
          <text
            x={padL - 6}
            y={yAt(tv) + 3}
            textAnchor="end"
            fontSize={10}
            fill="currentColor"
            opacity={0.6}
          >
            {tv.toFixed(1)}%
          </text>
        </g>
      ))}

      {conePoints && (
        <polygon points={conePoints} fill="#c08420" fillOpacity={0.14} />
      )}

      <path
        d={toPath(seriesBase)}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.45}
        strokeWidth={1.75}
        strokeDasharray="4 4"
      />
      <path
        d={toPath(seriesProg)}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
      />

      {years.map((y, i) => (
        <g key={y.calendarYear}>
          <circle
            cx={xAt(i)}
            cy={yAt(seriesProg[i])}
            r={3.5}
            fill="currentColor"
          />
          <text
            x={xAt(i)}
            y={H - 6}
            textAnchor="middle"
            fontSize={10}
            fill="currentColor"
            opacity={0.7}
          >
            {y.calendarYear}
          </text>
        </g>
      ))}
    </svg>
  );
}
