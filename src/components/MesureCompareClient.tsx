"use client";

import { useMemo, useState } from "react";
import {
  formatCo2Tonnes,
  formatEauMm3,
  formatSignedEur,
  formatSolsHa,
} from "@/lib/chiffrage/v2";

export interface MeasureForCompare {
  id: string;
  title: string;
  group: string; // "Bloc › Chapitre"
  /** Euros canoniques signés annualisés (`undefined` = non chiffré). */
  budget?: number;
  /** t CO₂eq/an */
  co2?: number;
  /** ha (mandat) */
  sols?: number;
  /** Mm³/an */
  eau?: number;
}

export interface CitizenForCompare {
  id: string;
  title: string;
  overrides: Record<
    string,
    { budgetValue?: number; co2Value?: number; solsValue?: number; eauValue?: number }
  >;
}

type Capital = "budget" | "co2" | "sols" | "eau";

const CAPITALS: { key: Capital; label: string; unit: string; color: string }[] = [
  { key: "budget", label: "Budget €/an", unit: "€/an", color: "text-encre" },
  { key: "co2", label: "CO₂", unit: "t CO₂eq/an", color: "text-capital-co2" },
  { key: "sols", label: "Sols", unit: "ha", color: "text-capital-sols" },
  { key: "eau", label: "Eau", unit: "Mm³/an", color: "text-capital-eau" },
];

function formatCapitalValue(capital: Capital, val: number): string {
  switch (capital) {
    case "budget":
      return formatSignedEur(val);
    case "co2":
      return formatCo2Tonnes(val);
    case "sols":
      return formatSolsHa(val);
    case "eau":
      return formatEauMm3(val);
  }
}

function getValue(
  measureId: string,
  budgetId: "officiel" | string,
  capital: Capital,
  measures: MeasureForCompare[],
  citizens: CitizenForCompare[],
): number | undefined {
  const m = measures.find((x) => x.id === measureId);
  if (!m) return undefined;
  const official = m[capital];
  if (budgetId === "officiel") return official;
  const citizen = citizens.find((c) => c.id === budgetId);
  if (!citizen) return official;
  const ov = citizen.overrides[measureId];
  const map: Record<Capital, number | undefined> = {
    budget: ov?.budgetValue,
    co2: ov?.co2Value,
    sols: ov?.solsValue,
    eau: ov?.eauValue,
  };
  return map[capital] ?? official;
}

export function MesureCompareClient({
  measures,
  citizens,
  defaultCapital = "budget",
}: {
  measures: MeasureForCompare[];
  citizens: CitizenForCompare[];
  defaultCapital?: Capital;
}) {
  const [budgetA, setBudgetA] = useState<string>("officiel");
  const [budgetB, setBudgetB] = useState<string>(citizens[0]?.id ?? "officiel");
  const [capital, setCapital] = useState<Capital>(defaultCapital);
  const [sortBy, setSortBy] = useState<"alpha" | "delta" | "abs">("delta");

  const capMeta = CAPITALS.find((c) => c.key === capital)!;

  const rows = useMemo(() => {
    return measures.map((m) => {
      const a = getValue(m.id, budgetA, capital, measures, citizens);
      const b = getValue(m.id, budgetB, capital, measures, citizens);
      const delta = (b ?? 0) - (a ?? 0);
      return { ...m, a, b, delta };
    });
  }, [measures, citizens, budgetA, budgetB, capital]);

  const sorted = useMemo(() => {
    if (sortBy === "alpha") return [...rows].sort((x, y) => x.title.localeCompare(y.title));
    if (sortBy === "delta") return [...rows].sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta));
    return [...rows].sort((x, y) => Math.abs(y.a ?? 0) - Math.abs(x.a ?? 0));
  }, [rows, sortBy]);

  const maxVal = useMemo(() => {
    let m = 0;
    for (const r of rows) {
      m = Math.max(m, Math.abs(r.a ?? 0), Math.abs(r.b ?? 0));
    }
    return m || 1;
  }, [rows]);

  const totals = useMemo(() => {
    let sumA = 0;
    let sumB = 0;
    let countA = 0;
    let countB = 0;
    for (const r of rows) {
      if (r.a !== undefined) {
        sumA += r.a;
        countA++;
      }
      if (r.b !== undefined) {
        sumB += r.b;
        countB++;
      }
    }
    return { sumA, sumB, countA, countB };
  }, [rows]);

  if (citizens.length === 0) return null;

  const budgetOptions = [
    { id: "officiel", label: "Officiel" },
    ...citizens.map((c) => ({ id: c.id, label: c.title })),
  ];

  const visibleRows = sorted.filter((r) => r.a !== undefined || r.b !== undefined);

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-2">
        <div className="label">Comparaison mesure par mesure</div>
        <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[10px] normal-case tracking-normal text-encre-muted">
          {visibleRows.length} / {measures.length} mesures chiffrées sur cet axe
        </span>
      </div>

      {/* Sélecteurs */}
      <div className="mt-3 flex flex-wrap items-end gap-3">
        <div>
          <div className="label mb-1 text-[10px]">Scénario A (référence)</div>
          <select
            className="field text-sm"
            value={budgetA}
            onChange={(e) => setBudgetA(e.target.value)}
          >
            {budgetOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className="label mb-1 text-[10px]">Scénario B (comparé)</div>
          <select
            className="field text-sm"
            value={budgetB}
            onChange={(e) => setBudgetB(e.target.value)}
          >
            {budgetOptions.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <div className="label mb-1 text-[10px]">Indicateur</div>
          <div className="flex overflow-hidden rounded-lg border border-trait">
            {CAPITALS.map((cap) => (
              <button
                key={cap.key}
                type="button"
                onClick={() => setCapital(cap.key)}
                className={`px-3 py-1.5 text-xs transition-colors ${
                  capital === cap.key
                    ? "bg-encre text-creme-50"
                    : "bg-surface text-encre-muted hover:bg-creme-100"
                }`}
              >
                {cap.label}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="label mb-1 text-[10px]">Tri</div>
          <select
            className="field text-xs"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as typeof sortBy)}
          >
            <option value="delta">Δ le plus grand</option>
            <option value="abs">Valeur A la plus haute</option>
            <option value="alpha">Alphabétique</option>
          </select>
        </div>
      </div>

      {/* Résumé totaux */}
      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
        {[
          {
            label: `Total A · ${budgetOptions.find((o) => o.id === budgetA)?.label}`,
            val: totals.countA > 0 ? formatCapitalValue(capital, totals.sumA) : "Non quantifié",
            main: true,
          },
          {
            label: `Total B · ${budgetOptions.find((o) => o.id === budgetB)?.label}`,
            val: totals.countB > 0 ? formatCapitalValue(capital, totals.sumB) : "Non quantifié",
            main: false,
          },
          {
            label: "Δ B − A",
            val:
              totals.countA > 0 || totals.countB > 0
                ? formatCapitalValue(capital, totals.sumB - totals.sumA)
                : "—",
            main: false,
          },
        ].map(({ label, val, main }) => (
          <div key={label} className={`card p-3 ${main ? "border-encre" : ""}`}>
            <div className="label text-[10px]">{label}</div>
            <div className={`mt-1 font-mono text-base font-semibold tabular-nums ${capMeta.color}`}>
              {val}
            </div>
          </div>
        ))}
      </div>

      {/* Tableau */}
      {visibleRows.length === 0 ? (
        <div className="card mt-4 p-4 text-xs text-encre-muted">
          Aucune mesure n&apos;est quantifiée sur « {capMeta.label} » dans ces deux scénarios.
        </div>
      ) : (
        <div className="mt-4 overflow-x-auto rounded-card border border-trait">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-trait bg-creme-100 text-left">
                <th className="label px-4 py-2 font-normal">Mesure</th>
                <th className={`label px-3 py-2 text-right font-normal ${capMeta.color}`}>A</th>
                <th className={`label px-3 py-2 text-right font-normal ${capMeta.color}`}>B</th>
                <th className="label px-3 py-2 text-right font-normal">Δ B−A</th>
                <th className="label px-4 py-2 font-normal">Visualisation</th>
              </tr>
            </thead>
            <tbody>
              {visibleRows.map((row) => {
                const ratioA = Math.abs(row.a ?? 0) / maxVal;
                const ratioB = Math.abs(row.b ?? 0) / maxVal;
                const deltaColor =
                  row.delta === 0
                    ? "text-encre-ghost"
                    : capital === "budget"
                      ? row.delta > 0
                        ? "text-capital-biodiv"
                        : "text-conteste"
                      : row.delta > 0
                        ? "text-conteste"
                        : "text-capital-biodiv";
                return (
                  <tr
                    key={row.id}
                    className="border-b border-trait/50 last:border-0 hover:bg-creme-100/50"
                  >
                    <td className="px-4 py-2.5">
                      <div className="font-medium leading-snug">{row.title}</div>
                      <div className="text-[10px] text-encre-ghost">{row.group}</div>
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.a !== undefined ? (
                        formatCapitalValue(capital, row.a)
                      ) : (
                        <span className="text-encre-ghost">Non chiffré</span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right font-mono text-xs tabular-nums">
                      {row.b !== undefined ? (
                        formatCapitalValue(capital, row.b)
                      ) : (
                        <span className="text-encre-ghost">Non chiffré</span>
                      )}
                    </td>
                    <td className={`px-3 py-2.5 text-right font-mono text-xs tabular-nums ${deltaColor}`}>
                      {row.delta !== 0 ? formatCapitalValue(capital, row.delta) : "="}
                    </td>
                    <td className="px-4 py-2.5">
                      <DualBar
                        ratioA={ratioA}
                        ratioB={ratioB}
                        signA={Math.sign(row.a ?? 0)}
                        signB={Math.sign(row.b ?? 0)}
                      />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      <p className="mt-2 text-xs text-encre-ghost">
        Toute mesure sans surcharge citoyenne hérite automatiquement du chiffrage officiel. Les
        indicateurs ne sont jamais additionnés entre eux.
      </p>
    </div>
  );
}

function DualBar({
  ratioA,
  ratioB,
  signA,
  signB,
}: {
  ratioA: number;
  ratioB: number;
  signA: number;
  signB: number;
}) {
  const wA = `${Math.min(ratioA * 100, 100).toFixed(1)}%`;
  const wB = `${Math.min(ratioB * 100, 100).toFixed(1)}%`;
  const colorA = signA >= 0 ? "bg-encre/60" : "bg-capital-biodiv/60";
  const colorB = signB >= 0 ? "bg-conteste/60" : "bg-capital-biodiv/30";
  return (
    <div className="flex w-28 flex-col gap-0.5">
      <div className="flex h-2 items-center gap-0.5">
        <div className={`h-2 rounded-sm ${colorA}`} style={{ width: wA }} title="A" />
      </div>
      <div className="flex h-2 items-center gap-0.5">
        <div className={`h-2 rounded-sm ${colorB}`} style={{ width: wB }} title="B" />
      </div>
    </div>
  );
}
