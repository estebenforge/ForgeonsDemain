"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type { ReactNode } from "react";
import { setPinnedCitizenBudgetAction } from "@/app/(app)/editeur/[programId]/actions";

export interface CitizenBudgetSummary {
  id: string;
  title: string;
  description?: string;
  ownerId: string;
  overrideCount: number;
  budgetSum: number;
  ecoScore: number;
  co2Sum: number;
  solsSum: number;
  eauSum: number;
  unite: string;
  createdAt: string;
}

function signe(n: number) {
  const abs = Math.abs(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
  return (n > 0 ? "+ " : n < 0 ? "− " : "") + abs;
}

export function BudgetTabsClient({
  slug,
  programId,
  isOwner,
  pinnedId,
  citizenSummaries,
  officialContent,
}: {
  slug: string;
  programId: string;
  isOwner: boolean;
  pinnedId: string | null;
  citizenSummaries: CitizenBudgetSummary[];
  officialContent: ReactNode;
}) {
  const [activeTab, setActiveTab] = useState<"officiel" | string>("officiel");
  const [pinning, startPin] = useTransition();

  function pin(budgetId: string | null) {
    startPin(async () => {
      await setPinnedCitizenBudgetAction({ programId, slug, budgetId });
    });
  }

  const activeCitizen = citizenSummaries.find((s) => s.id === activeTab);

  return (
    <div>
      {/* Barre d'onglets */}
      <div className="mt-6 flex flex-wrap items-center gap-1 overflow-x-auto border-b border-trait pb-0">
        <Tab
          label="Officiel"
          badge="◎"
          active={activeTab === "officiel"}
          onClick={() => setActiveTab("officiel")}
        />
        {citizenSummaries.map((s) => (
          <Tab
            key={s.id}
            label={s.title}
            badge={pinnedId === s.id ? "★" : undefined}
            active={activeTab === s.id}
            onClick={() => setActiveTab(s.id)}
          />
        ))}
        {citizenSummaries.length === 0 && (
          <span className="px-3 pb-2 text-xs text-encre-ghost">
            Aucune simulation citoyenne —{" "}
            <Link href={`/programme/${slug}/simuler`} className="underline hover:text-encre">
              en créer une
            </Link>
          </span>
        )}
        {citizenSummaries.length > 0 && (
          <Link
            href={`/programme/${slug}/simuler`}
            className="ml-auto mb-2 rounded border border-trait bg-creme-100 px-2 py-1 text-xs text-encre-muted hover:bg-creme-200"
          >
            + Nouvelle simulation
          </Link>
        )}
      </div>

      {/* Contenu officiel */}
      <div className={activeTab === "officiel" ? "mt-6" : "hidden"}>
        {officialContent}

        {/* Simulations citoyennes résumées sous le budget officiel */}
        {citizenSummaries.length > 0 && (
          <div className="mt-8">
            <div className="label mb-3 flex items-center gap-2">
              Simulations citoyennes
              <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[10px] normal-case tracking-normal text-encre-muted">
                {citizenSummaries.length} simulation{citizenSummaries.length > 1 ? "s" : ""}
              </span>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {citizenSummaries.map((s) => (
                <CitizenCard
                  key={s.id}
                  summary={s}
                  slug={slug}
                  isPinned={pinnedId === s.id}
                  isOwner={isOwner}
                  pinning={pinning}
                  onPin={pin}
                  onClick={() => setActiveTab(s.id)}
                />
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Contenu citoyen sélectionné */}
      {activeCitizen && (
        <div className="mt-6">
          <CitizenDetail
            summary={activeCitizen}
            slug={slug}
            isPinned={pinnedId === activeCitizen.id}
            isOwner={isOwner}
            pinning={pinning}
            onPin={pin}
          />
        </div>
      )}
    </div>
  );
}

function Tab({
  label,
  badge,
  active,
  onClick,
}: {
  label: string;
  badge?: string;
  active: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      className={`flex items-center gap-1.5 rounded-t border-b-2 px-4 py-2 text-sm transition-colors ${
        active
          ? "border-encre bg-surface font-medium text-encre"
          : "border-transparent text-encre-muted hover:border-encre-ghost hover:text-encre"
      }`}
    >
      {badge && <span className={active ? "text-or" : "text-encre-ghost"}>{badge}</span>}
      <span className="max-w-[140px] truncate">{label}</span>
    </button>
  );
}

function CitizenCard({
  summary,
  slug,
  isPinned,
  isOwner,
  pinning,
  onPin,
  onClick,
}: {
  summary: CitizenBudgetSummary;
  slug: string;
  isPinned: boolean;
  isOwner: boolean;
  pinning: boolean;
  onPin: (id: string | null) => void;
  onClick: () => void;
}) {
  return (
    <div
      className={`card cursor-pointer p-4 transition-shadow hover:shadow-md ${isPinned ? "border-or-border bg-or-bg/20" : ""}`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="font-medium leading-snug">{summary.title}</div>
        {isPinned && <span className="shrink-0 text-xs text-or">★ Référence</span>}
      </div>
      {summary.description && (
        <p className="mt-1 text-xs text-encre-muted line-clamp-2">{summary.description}</p>
      )}
      <div className="mt-3 space-y-0.5 text-xs text-encre-ghost">
        <div>{summary.overrideCount} mesure{summary.overrideCount !== 1 ? "s" : ""} réévaluée{summary.overrideCount !== 1 ? "s" : ""}</div>
        <div className="font-mono">
          Σ {signe(summary.budgetSum)} {summary.unite}
        </div>
        <div>Score éco : {summary.ecoScore > 0 ? "+" : ""}{summary.ecoScore} pts</div>
      </div>
      <div className="mt-3 flex items-center gap-2">
        <Link
          href={`/programme/${slug}/simuler/${summary.id}`}
          className="btn px-2 py-1 text-xs"
          onClick={(e) => e.stopPropagation()}
        >
          Ouvrir
        </Link>
        {isOwner && (
          <button
            disabled={pinning}
            onClick={(e) => { e.stopPropagation(); onPin(isPinned ? null : summary.id); }}
            className={`rounded border px-2 py-1 text-xs transition-colors ${
              isPinned
                ? "border-or-border bg-or-bg text-or hover:bg-or-bg/60"
                : "border-trait text-encre-muted hover:border-encre-muted"
            }`}
          >
            {isPinned ? "★ Retirer référence" : "Épingler"}
          </button>
        )}
      </div>
    </div>
  );
}

function CitizenDetail({
  summary,
  slug,
  isPinned,
  isOwner,
  pinning,
  onPin,
}: {
  summary: CitizenBudgetSummary;
  slug: string;
  isPinned: boolean;
  isOwner: boolean;
  pinning: boolean;
  onPin: (id: string | null) => void;
}) {
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold">{summary.title}</h2>
            {isPinned && (
              <span className="rounded-full border border-or-border bg-or-bg px-2 py-0.5 text-xs text-or">
                ★ Référence
              </span>
            )}
          </div>
          {summary.description && (
            <p className="mt-1 text-sm text-encre-muted">{summary.description}</p>
          )}
          <p className="mt-1 text-xs text-encre-ghost">
            Simulation citoyenne · {new Date(summary.createdAt).toLocaleDateString("fr-FR")}
          </p>
        </div>
        <div className="flex gap-2">
          <Link href={`/programme/${slug}/simuler/${summary.id}`} className="btn px-3 py-2 text-sm">
            ✎ Ouvrir la simulation
          </Link>
          {isOwner && (
            <button
              disabled={pinning}
              onClick={() => onPin(isPinned ? null : summary.id)}
              className={`rounded border px-3 py-2 text-sm transition-colors ${
                isPinned
                  ? "border-or-border bg-or-bg text-or hover:bg-or-bg/60"
                  : "border-trait text-encre-muted hover:border-encre-muted"
              }`}
            >
              {isPinned ? "★ Retirer comme référence" : "Épingler comme référence"}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* Budget */}
        <div className="card p-5">
          <div className="label mb-3">Budget ({summary.unite}/an)</div>
          <div className="text-2xl font-semibold tabular-nums">
            {signe(summary.budgetSum)} {summary.unite}
          </div>
          <p className="mt-2 text-xs text-encre-muted">
            Somme des mesures réévaluées ({summary.overrideCount} sur X). Les mesures sans
            réévaluation utilisent le chiffrage officiel.
          </p>
        </div>

        {/* Score éco */}
        <div className="card p-5">
          <div className="label mb-3">Score écologique qualitatif</div>
          <div className={`text-2xl font-semibold tabular-nums ${
            summary.ecoScore > 0 ? "text-capital-biodiv" : summary.ecoScore < 0 ? "text-conteste" : "text-encre-muted"
          }`}>
            {summary.ecoScore > 0 ? "+" : ""}{summary.ecoScore} pts
          </div>
          <p className="mt-2 text-xs text-encre-muted">
            Notation +++/--- par mesure. Indicatif uniquement.
          </p>
        </div>

        {/* Capitaux éco */}
        <div className="card p-5">
          <div className="label mb-3">Capitaux écologiques</div>
          <div className="space-y-1 text-sm">
            <div className="flex justify-between">
              <span className="text-encre-muted">CO₂ (t eq/an)</span>
              <span className="font-mono text-capital-co2">{signe(summary.co2Sum)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-encre-muted">Sols (m²/an)</span>
              <span className="font-mono text-capital-sols">{signe(summary.solsSum)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-encre-muted">Eau (m³/an)</span>
              <span className="font-mono text-capital-eau">{signe(summary.eauSum)}</span>
            </div>
          </div>
          <p className="mt-3 text-xs text-encre-muted">
            Chiffrage citoyen — sans compensation entre capitaux.
          </p>
        </div>
      </div>
    </div>
  );
}
