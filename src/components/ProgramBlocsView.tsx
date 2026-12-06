"use client";

import type { ReactNode } from "react";
import { useEffect, useState } from "react";
import Link from "next/link";
import { ForkButton } from "@/components/ForkButton";
import { BlocProvenanceGraph } from "@/components/BlocProvenanceGraph";
import { AttestationPills, KeyMeasureTag, StarCount } from "@/components/ui";
import { SourcesList } from "@/components/SourcesEditor";
import type { Bloc, IndicativeCosting, Measure, Provenance as ProvenanceData } from "@/types";

// Navigation entre blocs (côté client, car la page publique est statique/SSG) +
// contenu du bloc sélectionné. L'aside (double chiffrage) et la nav des pages
// sont rendus côté serveur et passés en props — on garde ainsi la page statique.
export function ProgramBlocsView({
  slug,
  blocs,
  pagesNav,
  aside,
}: {
  slug: string;
  blocs: Bloc[];
  pagesNav: ReactNode;
  aside: ReactNode;
}) {
  const [activeId, setActiveId] = useState(blocs[0]?.id ?? "");
  const [expanded, setExpanded] = useState<{ measure: Measure; isKey: boolean } | null>(null);
  const bloc = blocs.find((b) => b.id === activeId) ?? blocs[0];

  return (
    <>
      {/* Navigation blocs + pages */}
      <div className="mt-6 flex flex-wrap items-center justify-between gap-4 border-y border-trait py-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="label mr-1">Blocs</span>
          {blocs.map((b) => (
            <button
              key={b.id}
              onClick={() => setActiveId(b.id)}
              className={`pill ${b.id === bloc?.id ? "pill-active" : ""}`}
            >
              {b.title}
            </button>
          ))}
        </div>
        {pagesNav}
      </div>

      {/* Contenu : bloc sélectionné + double chiffrage */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        <section className="space-y-8">
          {bloc && (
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
              {bloc.chapters.map((chapter) => (
                <div key={chapter.id} className="mb-8">
                  <div className="label flex flex-wrap items-center justify-between gap-2">
                    <span className="flex items-center gap-2">
                      Chapitre · {chapter.title}
                      <span className="font-sans normal-case tracking-normal text-encre-ghost">
                        ⧉ réf chapitre
                      </span>
                    </span>
                    <ForkButton sourceSlug={slug} nodeId={chapter.id} kind="chapter" />
                  </div>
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
                            slug={slug}
                            onExpand={() => setExpanded({ measure: m, isKey: intention.keyMeasureId === m.id })}
                          />
                        ))}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </div>
          )}
        </section>

        <aside className="space-y-4">{aside}</aside>
      </div>

      {expanded && (
        <MeasureModal
          measure={expanded.measure}
          isKey={expanded.isKey}
          slug={slug}
          onClose={() => setExpanded(null)}
        />
      )}
    </>
  );
}

// Crédit de provenance + compteur de réutilisation — commun à tout nœud forkable
// (mesure, intention, chapitre, bloc). Le crédit est conservé jusqu'à modification.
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
  slug,
  onExpand,
}: {
  measure: Measure;
  isKey: boolean;
  slug: string;
  onExpand: () => void;
}) {
  return (
    <div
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
          <StarCount n={measure.stars} />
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
        <span className="font-mono text-encre-ghost">
          forgeons://mesure/{measure.id}@{slug}
        </span>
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

function CostingRow({ label, val }: { label: string; val: IndicativeCosting[keyof IndicativeCosting] }) {
  return (
    <div className="flex items-center justify-between gap-4 py-1.5 text-sm border-b border-trait/50 last:border-0">
      <span className="text-encre-muted">{label}</span>
      <span className="font-mono font-medium">{val.display}</span>
    </div>
  );
}

function MeasureModal({
  measure,
  isKey,
  slug,
  onClose,
}: {
  measure: Measure;
  isKey: boolean;
  slug: string;
  onClose: () => void;
}) {
  useEffect(() => {
    const handler = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    document.addEventListener("keydown", handler);
    return () => document.removeEventListener("keydown", handler);
  }, [onClose]);

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-encre/60 px-4 py-10 overflow-y-auto backdrop-blur-sm"
      onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
    >
      <div className="w-full max-w-2xl rounded-card border border-trait bg-surface shadow-xl">
        {/* En-tête */}
        <div className={`flex items-start justify-between gap-3 p-5 ${isKey ? "border-b border-or-border bg-or-bg/30" : "border-b border-trait"}`}>
          <div className="flex items-center gap-2">
            {isKey && <span className="text-or text-lg">★</span>}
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
          {/* Corps */}
          <div>
            <div className="label mb-1">Description</div>
            <p className="text-sm leading-relaxed text-encre-soft whitespace-pre-wrap">{measure.body}</p>
          </div>

          {/* Objectif SMART */}
          {measure.smart && (
            <div className="rounded-lg border border-trait bg-creme-100 p-4 text-sm">
              <div className="label mb-2">◎ Objectif SMART</div>
              <div className="space-y-1 text-encre-soft">
                <div><span className="text-encre-muted">Indicateur :</span> {measure.smart.indicateur}</div>
                <div><span className="text-encre-muted">Cible :</span> {measure.smart.valeurCible}</div>
                <div><span className="text-encre-muted">Échéance :</span> {measure.smart.echeance}</div>
                {measure.smart.pointDepart && (
                  <div><span className="text-encre-muted">Point de départ :</span> {measure.smart.pointDepart}</div>
                )}
              </div>
            </div>
          )}

          {/* Double chiffrage */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-lg border border-trait p-4">
              <div className="label mb-2">Budget (indicatif)</div>
              <CostingRow label="€ / an" val={measure.costing.budget} />
            </div>
            <div className="rounded-lg border border-trait p-4">
              <div className="label mb-2">Empreinte écologique (indicatif)</div>
              <CostingRow label="CO₂ (t eq)" val={measure.costing.co2} />
              <CostingRow label="Sols (m²)" val={measure.costing.sols} />
              <CostingRow label="Biodiversité" val={measure.costing.biodiversite} />
              <CostingRow label="Eau" val={measure.costing.eau} />
            </div>
          </div>

          {/* Provenance */}
          {measure.copiedFrom && (
            <div className="rounded-lg border border-trait bg-creme-100 px-4 py-2 text-xs text-encre-muted">
              ⧉ Piochée dans « {measure.copiedFrom.programTitle} » — crédit conservé jusqu&apos;à modification.
            </div>
          )}
          {measure.attestations && (
            <AttestationPills a={measure.attestations} />
          )}

          {/* Sources */}
          {measure.sources && measure.sources.length > 0 && (
            <div>
              <div className="label mb-1.5">Sources</div>
              <SourcesList sources={measure.sources} />
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-wrap items-center gap-2 border-t border-trait pt-4 text-xs">
            <span className="font-mono text-encre-ghost">
              forgeons://mesure/{measure.id}@{slug}
            </span>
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
