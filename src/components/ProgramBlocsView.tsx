"use client";

import type { ReactNode } from "react";
import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import ecologieMethodoV2 from "../../methodologie/v2/ecologie.json";
import { ForkButton } from "@/components/ForkButton";
import { StarButton } from "@/components/StarButton";
import { BlocProvenanceGraph } from "@/components/BlocProvenanceGraph";
import { AttestationPills, KeyMeasureTag } from "@/components/ui";
import { SourcesList } from "@/components/SourcesEditor";
import {
  BUDGET_VERT_AXES,
  formatCo2Tonnes,
  formatEauMm3,
  formatEur,
  formatSolsHa,
  measureToCostingInputV2,
  type BudgetVertAxisId,
  type BudgetVertState,
  type MeasureBudgetV2,
} from "@/lib/chiffrage/v2";
import type { Bloc, Measure, Provenance as ProvenanceData } from "@/types";

const AXIS_SHORT = new Map(
  ecologieMethodoV2.axes.map((a) => [a.id as BudgetVertAxisId, a.shortLabel]),
);

const STATE_BADGE: Record<BudgetVertState, { label: string; cls: string }> = {
  favorable: {
    label: "Favorable",
    cls: "border-capital-biodiv/40 bg-capital-biodiv/15 text-capital-biodiv",
  },
  mixte: { label: "Mixte", cls: "border-or-border bg-or-bg text-or" },
  neutre: { label: "Neutre", cls: "border-trait bg-creme-100 text-encre-ghost" },
  defavorable: {
    label: "Défavorable",
    cls: "border-conteste-border bg-conteste-bg text-conteste",
  },
  non_evalue: {
    label: "Non évalué",
    cls: "border-trait bg-creme-200 text-encre-muted",
  },
};

function formatMeasureBudgetLine(budget: MeasureBudgetV2): string {
  if (budget.status === "non_chiffre") return "Non chiffré";
  if (budget.status === "sans_impact_budgetaire") return "Sans impact budgétaire (0 €)";
  const sign =
    budget.kind === "depense" ? "− " : budget.kind === "recette" ? "+ " : "⇄ ";
  const hor =
    budget.horizon === "annuel"
      ? "/an"
      : budget.horizon === "mandat"
        ? " (mandat 5 ans)"
        : ` (ponctuel A${budget.yearOffset ?? 1})`;
  return `${sign}${formatEur(budget.amountEur, budget.displayUnit)}${hor}`;
}

export function ProgramBlocsView({
  slug,
  blocs,
  starredMeasureIds = [],
  pagesNav,
  aside,
}: {
  slug: string;
  blocs: Bloc[];
  starredMeasureIds?: string[];
  pagesNav: ReactNode;
  aside: ReactNode;
}) {
  const [activeId, setActiveId] = useState(blocs[0]?.id ?? "");
  const [searchQuery, setSearchQuery] = useState("");
  const [collapsedChapters, setCollapsedChapters] = useState<Set<string>>(new Set());
  const [expanded, setExpanded] = useState<{
    measure: Measure;
    blocId: string;
    blocTitle: string;
    isKey: boolean;
  } | null>(null);
  const bloc = blocs.find((b) => b.id === activeId) ?? blocs[0];
  const starredSet = new Set(starredMeasureIds);

  const totalMeasuresCount = useMemo(
    () =>
      blocs.reduce(
        (acc, b) =>
          acc +
          b.chapters.reduce(
            (ca, c) => ca + c.intentions.reduce((ia, i) => ia + i.measures.length, 0),
            0,
          ),
        0,
      ),
    [blocs],
  );

  const searchHits = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (q.length < 2) return null;
    const hits: {
      measure: Measure;
      blocId: string;
      blocTitle: string;
      chapterTitle: string;
      isKey: boolean;
    }[] = [];
    for (const b of blocs) {
      for (const c of b.chapters) {
        for (const it of c.intentions) {
          for (const m of it.measures) {
            if (
              m.title.toLowerCase().includes(q) ||
              m.body.toLowerCase().includes(q) ||
              c.title.toLowerCase().includes(q)
            ) {
              hits.push({
                measure: m,
                blocId: b.id,
                blocTitle: b.title,
                chapterTitle: c.title,
                isKey: it.keyMeasureId === m.id,
              });
            }
          }
        }
      }
    }
    return hits;
  }, [blocs, searchQuery]);

  const toggleChapter = (chapterId: string) =>
    setCollapsedChapters((prev) => {
      const next = new Set(prev);
      if (next.has(chapterId)) next.delete(chapterId);
      else next.add(chapterId);
      return next;
    });

  return (
    <>
      {/* Navigation blocs + recherche transversale + pages */}
      <div className="mt-6 space-y-3 border-y border-trait py-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {pagesNav}
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Rechercher parmi les ${totalMeasuresCount} mesures…`}
            className="w-full rounded-md border border-trait bg-creme-50 px-3 py-1.5 text-xs sm:w-72"
          />
        </div>
        {!searchHits && (
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="label mr-1">Blocs ({blocs.length})</span>
            {blocs.map((b) => {
              const bCount = b.chapters.reduce(
                (ca, c) => ca + c.intentions.reduce((ia, i) => ia + i.measures.length, 0),
                0,
              );
              return (
                <button
                  key={b.id}
                  onClick={() => {
                    setActiveId(b.id);
                    setCollapsedChapters(new Set());
                  }}
                  className={`pill ${b.id === bloc?.id ? "pill-active" : ""}`}
                >
                  {b.title}{" "}
                  <span className="ml-1 opacity-65">({bCount})</span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* Contenu : résultats de recherche OU bloc sélectionné + double chiffrage */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <section className="space-y-6">
          {searchHits ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <div className="label">
                  {searchHits.length} mesure{searchHits.length > 1 ? "s" : ""} trouvée
                  {searchHits.length > 1 ? "s" : ""} pour « {searchQuery.trim()} »
                </div>
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  className="text-xs text-encre-muted underline hover:text-encre"
                >
                  Effacer la recherche
                </button>
              </div>
              {searchHits.length === 0 ? (
                <p className="card p-5 text-sm text-encre-muted">
                  Aucune mesure ne correspond à cette recherche.
                </p>
              ) : (
                searchHits.slice(0, 60).map((hit) => (
                  <div key={hit.measure.id} className="space-y-1">
                    <div className="text-[11px] text-encre-muted">
                      {hit.blocTitle} › {hit.chapterTitle}
                    </div>
                    <MeasureCard
                      measure={hit.measure}
                      isKey={hit.isKey}
                      isStarred={starredSet.has(hit.measure.id)}
                      slug={slug}
                      onExpand={() =>
                        setExpanded({
                          measure: hit.measure,
                          blocId: hit.blocId,
                          blocTitle: hit.blocTitle,
                          isKey: hit.isKey,
                        })
                      }
                    />
                  </div>
                ))
              )}
            </div>
          ) : bloc ? (
            <div key={bloc.id}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="label">Bloc</div>
                <ForkButton sourceSlug={slug} nodeId={bloc.id} kind="bloc" />
              </div>
              <h2 className="mb-2 text-2xl font-semibold">{bloc.title}</h2>
              <Provenance node={bloc} />
              <BlocProvenanceGraph bloc={bloc} />
              {bloc.intro && (
                <p className="mb-4 max-w-2xl text-sm leading-relaxed text-encre-soft">
                  {bloc.intro}
                </p>
              )}

              {/* Sommaire rapide des chapitres + repli/dépli */}
              {bloc.chapters.length > 1 && (
                <div className="mb-6 flex flex-wrap items-center justify-between gap-2 rounded-card border border-trait bg-creme-50 px-3.5 py-2.5 text-xs">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="label mr-1">Chapitres :</span>
                    {bloc.chapters.map((c) => (
                      <a
                        key={c.id}
                        href={`#chap-${c.id}`}
                        className="rounded border border-trait bg-surface px-2 py-0.5 text-[11px] text-encre-soft hover:border-encre hover:text-encre"
                      >
                        {c.title}
                      </a>
                    ))}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setCollapsedChapters(new Set(bloc.chapters.map((c) => c.id)))
                      }
                      className="text-[11px] text-encre-muted underline hover:text-encre"
                    >
                      Tout replier
                    </button>
                    <span className="text-encre-ghost">·</span>
                    <button
                      type="button"
                      onClick={() => setCollapsedChapters(new Set())}
                      className="text-[11px] text-encre-muted underline hover:text-encre"
                    >
                      Tout déplier
                    </button>
                  </div>
                </div>
              )}

              {bloc.chapters.map((chapter) => {
                const isChapCollapsed = collapsedChapters.has(chapter.id);
                const chapMeasureCount = chapter.intentions.reduce(
                  (a, it) => a + it.measures.length,
                  0,
                );
                return (
                <div key={chapter.id} id={`chap-${chapter.id}`} className="mb-6">
                  <div className="label flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => toggleChapter(chapter.id)}
                      className="flex items-center gap-2 text-left hover:text-encre"
                    >
                      <span>{isChapCollapsed ? "▸" : "▾"}</span>
                      <span>Chapitre · {chapter.title}</span>
                      <span className="font-sans normal-case tracking-normal text-encre-ghost">
                        ({chapMeasureCount} mes.)
                      </span>
                    </button>
                    <ForkButton sourceSlug={slug} nodeId={chapter.id} kind="chapter" />
                  </div>
                  {!isChapCollapsed && (
                  <>
                  <Provenance node={chapter} />
                  {chapter.intro && (
                    <p className="mt-1 max-w-2xl text-sm leading-relaxed text-encre-soft">
                      {chapter.intro}
                    </p>
                  )}
                  {chapter.intentions.map((intention) => (
                    <div key={intention.id} className="mt-4">
                      <h3 className="flex flex-wrap items-center justify-between gap-2 text-lg font-medium">
                        <span className="flex items-center gap-2">
                          Intention — {intention.title}
                          <span className="font-mono text-xs text-encre-ghost">
                            ⧉ réf intention
                          </span>
                        </span>
                        <ForkButton
                          sourceSlug={slug}
                          nodeId={intention.id}
                          kind="intention"
                        />
                      </h3>
                      <Provenance node={intention} />
                      <p className="mt-1 text-sm italic text-encre-muted">
                        Le sens : {intention.sens}
                      </p>
                      <div className="mt-4 space-y-3">
                        {intention.measures.map((m) => (
                          <MeasureCard
                            key={m.id}
                            measure={m}
                            isKey={intention.keyMeasureId === m.id}
                            isStarred={starredSet.has(m.id)}
                            slug={slug}
                            onExpand={() =>
                              setExpanded({
                                measure: m,
                                blocId: bloc.id,
                                blocTitle: bloc.title,
                                isKey: intention.keyMeasureId === m.id,
                              })
                            }
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                  </>
                  )}
                </div>
                );
              })}
            </div>
          ) : null}
        </section>

        <aside className="space-y-4">{aside}</aside>
      </div>

      {expanded && (
        <MeasureModal
          measure={expanded.measure}
          blocId={expanded.blocId}
          blocTitle={expanded.blocTitle}
          isKey={expanded.isKey}
          slug={slug}
          onClose={() => setExpanded(null)}
        />
      )}
    </>
  );
}

function Provenance({
  node,
}: {
  node: { copiedFrom?: ProvenanceData; reuses?: number };
}) {
  return (
    <>
      {node.copiedFrom && (
        <p className="mt-2 text-xs text-encre-muted">
          ⧉ pioché de « {node.copiedFrom.programTitle} » — crédit conservé jusqu&apos;à
          modification.
        </p>
      )}
      {node.reuses ? (
        <p className="mt-1 text-xs text-encre-muted">
          ⑂ réutilisé {node.reuses} fois dans d&apos;autres programmes.
        </p>
      ) : null}
    </>
  );
}

function MeasureCard({
  measure,
  isKey,
  isStarred,
  slug,
  onExpand,
}: {
  measure: Measure;
  isKey: boolean;
  isStarred: boolean;
  slug: string;
  onExpand: () => void;
}) {
  return (
    <div
      id={`mesure-${measure.id}`}
      className={`rounded-card border p-4 ${
        isKey ? "border-or-border bg-or-bg/40" : "border-trait bg-surface"
      }`}
    >
      <div className="flex items-start justify-between gap-3">
        <button
          onClick={onExpand}
          className="flex flex-1 items-center gap-2 text-left hover:underline focus:outline-none"
        >
          {isKey && <span className="text-or">★</span>}
          <span className="font-medium">{measure.title}</span>
          {isKey && <KeyMeasureTag />}
        </button>
        <div className="flex items-center gap-2">
          <StarButton
            slug={slug}
            targetType="measure"
            targetId={measure.id}
            initialCount={measure.stars}
            initialStarred={isStarred}
            compact
          />
          <button
            onClick={onExpand}
            className="rounded border border-trait bg-creme-100 px-2 py-0.5 text-xs text-encre-muted hover:bg-creme-200"
            title="Voir le détail"
          >
            ↗ Lire
          </button>
        </div>
      </div>
      <p className="mt-2 line-clamp-2 text-sm text-encre-soft">{measure.body}</p>
      <Provenance node={measure} />
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs">
        <Link
          href={`/programme/${slug}/mesure/${measure.id}`}
          className="font-mono text-encre-ghost hover:text-encre hover:underline"
          title="Permalien de cette mesure"
        >
          🔗 /mesure/{measure.id.slice(0, 12)}
        </Link>
        <ForkButton sourceSlug={slug} nodeId={measure.id} kind="measure" />
        <Link
          href={`/programme/${slug}/debats?targetType=measure&targetId=${measure.id}`}
          className="btn px-2 py-1 text-xs"
        >
          💬 Débattre
        </Link>
        <Link
          href={`/programme/${slug}/proposer?kind=modifier-mesure&measureId=${measure.id}`}
          className="btn px-2 py-1 text-xs"
        >
          ✎ Proposer une modif
        </Link>
        <AttestationPills a={measure.attestations} />
      </div>
    </div>
  );
}

function MeasureModal({
  measure,
  blocId,
  blocTitle,
  isKey,
  slug,
  onClose,
}: {
  measure: Measure;
  blocId: string;
  blocTitle: string;
  isKey: boolean;
  slug: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  const inputV2 = measureToCostingInputV2(measure, blocId, blocTitle);
  const touchedAxes = BUDGET_VERT_AXES.filter(
    (ax) => (inputV2.ecologie.axes[ax]?.state ?? "neutre") !== "neutre",
  );
  const phys = inputV2.ecologie.physical;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-encre/60 px-4 py-10 backdrop-blur-sm"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="w-full max-w-2xl rounded-card border border-trait bg-surface shadow-xl">
        <div
          className={`flex items-start justify-between gap-3 p-5 ${
            isKey ? "border-b border-or-border bg-or-bg/30" : "border-b border-trait"
          }`}
        >
          <div className="flex items-center gap-2">
            {isKey && <span className="text-lg text-or">★</span>}
            <h2 className="text-lg font-semibold leading-snug">{measure.title}</h2>
            {isKey && <KeyMeasureTag />}
          </div>
          <button
            onClick={onClose}
            className="ml-2 shrink-0 rounded border border-trait bg-creme-100 px-2 py-1 text-xs text-encre-muted hover:bg-creme-200"
          >
            ✕ Fermer
          </button>
        </div>

        <div className="space-y-5 p-5">
          <div>
            <div className="label mb-1">Description</div>
            <p className="whitespace-pre-wrap text-sm leading-relaxed text-encre-soft">
              {measure.body}
            </p>
          </div>

          {measure.smart && (
            <div className="rounded-lg border border-trait bg-creme-100 p-4 text-sm">
              <div className="label mb-2">◎ Objectif SMART</div>
              <div className="space-y-1 text-encre-soft">
                <div>
                  <span className="text-encre-muted">Indicateur :</span> {measure.smart.indicateur}
                </div>
                <div>
                  <span className="text-encre-muted">Cible :</span> {measure.smart.valeurCible}
                </div>
                <div>
                  <span className="text-encre-muted">Échéance :</span> {measure.smart.echeance}
                </div>
                {measure.smart.pointDepart && (
                  <div>
                    <span className="text-encre-muted">Point de départ :</span>{" "}
                    {measure.smart.pointDepart}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Double chiffrage v2 */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-trait p-4">
              <div className="label mb-2">Budget v2 (€)</div>
              <div className="font-mono text-sm font-semibold">
                {formatMeasureBudgetLine(inputV2.budget)}
              </div>
              {inputV2.budget.note && (
                <p className="mt-1.5 text-xs text-encre-muted">{inputV2.budget.note}</p>
              )}
            </div>
            <div className="rounded-lg border border-trait p-4">
              <div className="label mb-2">Budget Vert (6 axes)</div>
              {touchedAxes.length === 0 ? (
                <p className="text-xs text-encre-muted">Neutre sur les 6 axes.</p>
              ) : (
                <div className="space-y-1.5">
                  {touchedAxes.map((ax) => {
                    const st = inputV2.ecologie.axes[ax]!.state;
                    return (
                      <div key={ax} className="flex items-center justify-between gap-2 text-xs">
                        <span className="text-encre-soft">{AXIS_SHORT.get(ax)}</span>
                        <span
                          className={`rounded-full border px-2 py-0.5 text-[10px] ${STATE_BADGE[st].cls}`}
                        >
                          {STATE_BADGE[st].label}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
              {(phys?.co2TonnesPerYear !== undefined ||
                phys?.solsHectares !== undefined ||
                phys?.eauMillionM3PerYear !== undefined) && (
                <div className="mt-2 space-y-0.5 border-t border-trait pt-2 font-mono text-[11px]">
                  {phys.co2TonnesPerYear !== undefined && (
                    <div className="text-capital-co2">
                      CO₂ : {formatCo2Tonnes(phys.co2TonnesPerYear)}
                    </div>
                  )}
                  {phys.solsHectares !== undefined && (
                    <div className="text-capital-sols">Sols : {formatSolsHa(phys.solsHectares)}</div>
                  )}
                  {phys.eauMillionM3PerYear !== undefined && (
                    <div className="text-capital-eau">
                      Eau : {formatEauMm3(phys.eauMillionM3PerYear)}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>

          {measure.copiedFrom && (
            <div className="rounded-lg border border-trait bg-creme-100 px-4 py-2 text-xs text-encre-muted">
              ⧉ Piochée dans « {measure.copiedFrom.programTitle} » — crédit conservé jusqu&apos;à
              modification.
            </div>
          )}

          {measure.sources && measure.sources.length > 0 && (
            <div>
              <div className="label mb-1.5">Sources</div>
              <SourcesList sources={measure.sources} />
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-trait pt-4 text-xs">
            <Link
              href={`/programme/${slug}/mesure/${measure.id}`}
              className="btn px-2.5 py-1 text-xs"
              onClick={onClose}
            >
              🔗 Ouvrir le permalien
            </Link>
            <ForkButton sourceSlug={slug} nodeId={measure.id} kind="measure" />
            <Link
              href={`/programme/${slug}/proposer?kind=modifier-mesure&measureId=${measure.id}`}
              className="btn px-2 py-1 text-xs"
              onClick={onClose}
            >
              ✎ Proposer une modif
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}
