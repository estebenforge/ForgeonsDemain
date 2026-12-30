"use client";

import { useMemo, useState } from "react";
import Link from "next/link";

export interface ComparableProgram {
  id: string;
  slug: string;
  title: string;
  visibility: "prive" | "public";
  version: string;
  blocsCount: number;
  measuresCount: number;
  coverageRatio: number | null;
  depensesAnnEur: number;
  recettesAnnEur: number;
  soldeStatiqueAnnEur: number;
  deficit2031Pct: number;
  dette2031Pct: number;
  ecoAxes: Array<{
    axis: string;
    label: string;
    favorable: number;
    mixte: number;
    defavorable: number;
  }>;
  measures: Array<{ id: string; title: string; blocTitle: string }>;
}

function fmtMd(eur: number, signed = false): string {
  const md = eur / 1e9;
  const p = signed && md > 0 ? "+" : "";
  return `${p}${md.toFixed(1).replace(".", ",")} Md€`;
}

export function ComparerClient({
  programs,
}: {
  programs: ComparableProgram[];
}) {
  const [selectedIds, setSelectedIds] = useState<string[]>(() =>
    programs.slice(0, 3).map((p) => p.id),
  );
  const [keyword, setKeyword] = useState("");

  const selected = useMemo(
    () =>
      selectedIds
        .map((id) => programs.find((p) => p.id === id))
        .filter((p): p is ComparableProgram => Boolean(p)),
    [programs, selectedIds],
  );

  function toggleProgram(id: string) {
    setSelectedIds((prev) => {
      if (prev.includes(id)) return prev.filter((x) => x !== id);
      if (prev.length >= 3) return [...prev.slice(1), id];
      return [...prev, id];
    });
  }

  const q = keyword.trim().toLowerCase();

  if (programs.length === 0) {
    return (
      <div className="card p-6 text-sm text-encre-muted">
        Aucun programme accessible pour le moment.
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Sélecteur de programmes (jusqu'à 3) */}
      <div className="card p-4">
        <div className="label mb-2">
          Programmes à comparer ({selected.length}/3 sélectionnés)
        </div>
        <div className="flex flex-wrap gap-2">
          {programs.map((p) => {
            const active = selectedIds.includes(p.id);
            return (
              <button
                key={p.id}
                type="button"
                onClick={() => toggleProgram(p.id)}
                className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-encre bg-encre text-creme-50"
                    : "border-trait bg-creme-50 text-encre-soft hover:border-encre-muted"
                }`}
              >
                {p.visibility === "prive" ? "Privé · " : ""}
                {p.title} ({p.measuresCount} mes.)
              </button>
            );
          })}
        </div>
      </div>

      {/* Tableau comparatif Budget + Macro + Budget Vert */}
      {selected.length > 0 && (
        <div className="card overflow-x-auto p-5">
          <div className="label mb-3">Synthèse financière &amp; macroéconomique (2031)</div>
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-trait">
                <th className="py-2 pr-4 text-encre-muted">Indicateur</th>
                {selected.map((p) => (
                  <th key={p.id} className="px-3 py-2 font-semibold">
                    <Link href={`/programme/${p.slug}`} className="hover:underline">
                      {p.title}
                    </Link>
                    <div className="font-mono text-[10px] font-normal text-encre-muted">
                      v{p.version} · {p.measuresCount} mesures
                    </div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-trait/60 font-mono">
              <tr>
                <td className="py-2 pr-4 font-sans text-encre-soft">Dépenses nouvelles /an</td>
                {selected.map((p) => (
                  <td key={p.id} className="px-3 py-2">
                    {fmtMd(p.depensesAnnEur)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-sans text-encre-soft">Recettes &amp; économies /an</td>
                {selected.map((p) => (
                  <td key={p.id} className="px-3 py-2">
                    {fmtMd(p.recettesAnnEur)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-sans font-medium text-encre">Solde statique /an</td>
                {selected.map((p) => (
                  <td
                    key={p.id}
                    className={`px-3 py-2 font-semibold ${
                      p.soldeStatiqueAnnEur >= 0 ? "text-verifie" : "text-conteste"
                    }`}
                  >
                    {fmtMd(p.soldeStatiqueAnnEur, true)}
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-sans text-encre-soft">Solde public / PIB (2031, bouclé)</td>
                {selected.map((p) => (
                  <td key={p.id} className="px-3 py-2">
                    {p.deficit2031Pct > 0 ? "+" : ""}
                    {p.deficit2031Pct.toFixed(1)} %
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-sans text-encre-soft">Dette brute / PIB (2031, bouclée)</td>
                {selected.map((p) => (
                  <td key={p.id} className="px-3 py-2 font-semibold">
                    {p.dette2031Pct.toFixed(1)} %
                  </td>
                ))}
              </tr>
              <tr>
                <td className="py-2 pr-4 font-sans text-encre-soft">Couverture chiffrage</td>
                {selected.map((p) => (
                  <td key={p.id} className="px-3 py-2">
                    {p.coverageRatio !== null
                      ? `${Math.round(p.coverageRatio * 100)} %`
                      : "Non chiffré"}
                  </td>
                ))}
              </tr>
            </tbody>
          </table>

          {/* Budget Vert 6 axes (non compensables) */}
          {selected[0]?.ecoAxes.length > 0 && (
            <div className="mt-6">
              <div className="label mb-2">
                Budget Vert — 6 axes (Favorable / Mixte / Défavorable)
              </div>
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-trait text-[11px] text-encre-muted">
                    <th className="py-1.5 pr-4">Axe environnemental</th>
                    {selected.map((p) => (
                      <th key={p.id} className="px-3 py-1.5">
                        {p.title}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-trait/60">
                  {selected[0].ecoAxes.map((axis, idx) => (
                    <tr key={axis.axis}>
                      <td className="py-1.5 pr-4 text-encre-soft">{axis.label}</td>
                      {selected.map((p) => {
                        const a = p.ecoAxes[idx];
                        return (
                          <td key={p.id} className="px-3 py-1.5 font-mono text-[11px]">
                            <span className="rounded bg-capital-biodiv/15 px-1.5 py-0.5 text-capital-biodiv">
                              +{a?.favorable ?? 0}
                            </span>{" "}
                            <span className="rounded bg-or-bg px-1.5 py-0.5 text-or">
                              ±{a?.mixte ?? 0}
                            </span>{" "}
                            <span className="rounded bg-conteste-bg px-1.5 py-0.5 text-conteste">
                              −{a?.defavorable ?? 0}
                            </span>
                          </td>
                        );
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Recherche transversale plein texte par mot-clé */}
      <div className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">Recherche transversale</div>
            <h2 className="mt-0.5 text-base font-semibold">
              Que proposent ces programmes sur un sujet précis ?
            </h2>
          </div>
          <input
            type="search"
            value={keyword}
            onChange={(e) => setKeyword(e.target.value)}
            placeholder="Ex. retraite, nucléaire, SMIC, santé, TVA…"
            className="w-full rounded-md border border-trait bg-creme-50 px-3 py-2 text-sm sm:w-80"
          />
        </div>

        {q.length >= 2 ? (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {selected.map((p) => {
              const hits = p.measures.filter(
                (m) =>
                  m.title.toLowerCase().includes(q) ||
                  m.blocTitle.toLowerCase().includes(q),
              );
              return (
                <div key={p.id} className="rounded-card border border-trait bg-creme-50 p-3.5">
                  <div className="flex items-center justify-between gap-2 border-b border-trait pb-2">
                    <Link
                      href={`/programme/${p.slug}`}
                      className="text-sm font-semibold hover:underline"
                    >
                      {p.title}
                    </Link>
                    <span className="rounded-full bg-creme-200 px-2 py-0.5 text-[11px]">
                      {hits.length} résultat{hits.length > 1 ? "s" : ""}
                    </span>
                  </div>
                  {hits.length === 0 ? (
                    <p className="mt-2 text-xs text-encre-muted">
                      Aucune mesure correspondante.
                    </p>
                  ) : (
                    <ul className="mt-2 space-y-1.5 text-xs">
                      {hits.slice(0, 12).map((m) => (
                        <li key={m.id}>
                          <Link
                            href={`/programme/${p.slug}/mesure/${m.id}`}
                            className="text-encre hover:underline"
                          >
                            {m.title}
                          </Link>
                          <div className="text-[10px] text-encre-muted">{m.blocTitle}</div>
                        </li>
                      ))}
                      {hits.length > 12 && (
                        <li className="text-[11px] text-encre-muted">
                          + {hits.length - 12} autre(s) mesure(s)…
                        </li>
                      )}
                    </ul>
                  )}
                </div>
              );
            })}
          </div>
        ) : (
          <p className="text-xs text-encre-muted">
            Tapez au moins 2 lettres (ex. « retraite », « nucléaire », « SMIC ») pour
            comparer les mesures correspondantes côte à côte.
          </p>
        )}
      </div>
    </div>
  );
}
