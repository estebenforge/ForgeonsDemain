"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import type { ReactNode } from "react";
import { setPinnedCitizenBudgetAction } from "@/app/(app)/editeur/[programId]/actions";
import {
  formatCo2Tonnes,
  formatEauMm3,
  formatEur,
  formatSignedEur,
  formatSolsHa,
} from "@/lib/chiffrage/v2";

export interface CitizenBudgetSummaryV2 {
  id: string;
  title: string;
  description?: string;
  ownerId: string;
  overriddenBudgetCount: number;
  reclassifiedAxesCount: number;
  totalMeasures: number;
  depensesAnnualizedEur: number;
  recettesAnnualizedEur: number;
  soldeAnnualizedEur: number;
  soldeDeltaEur: number;
  unestimatedCount: number;
  co2Net: number | null;
  solsNet: number | null;
  eauNet: number | null;
  createdAt: string;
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
  citizenSummaries: CitizenBudgetSummaryV2[];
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
            className="mb-2 ml-auto rounded border border-trait bg-creme-100 px-2 py-1 text-xs text-encre-muted hover:bg-creme-200"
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
  summary: CitizenBudgetSummaryV2;
  slug: string;
  isPinned: boolean;
  isOwner: boolean;
  pinning: boolean;
  onPin: (id: string | null) => void;
  onClick: () => void;
}) {
  return (
    <div
      className={`card cursor-pointer p-4 transition-shadow hover:shadow-md ${
        isPinned ? "border-or-border bg-or-bg/20" : ""
      }`}
      onClick={onClick}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="font-medium leading-snug">{summary.title}</div>
        {isPinned && <span className="shrink-0 text-xs text-or">★ Référence</span>}
      </div>
      {summary.description && (
        <p className="mt-1 line-clamp-2 text-xs text-encre-muted">{summary.description}</p>
      )}
      <div className="mt-3 space-y-0.5 text-xs text-encre-ghost">
        <div>
          {summary.overriddenBudgetCount} chiffrage
          {summary.overriddenBudgetCount > 1 ? "s" : ""} € · {summary.reclassifiedAxesCount}{" "}
          requalif. Budget Vert
        </div>
        <div className="font-mono text-encre-soft">
          Solde : {formatSignedEur(summary.soldeAnnualizedEur)}/an
        </div>
        <div className="font-mono">
          Δ vs officiel : {formatSignedEur(summary.soldeDeltaEur)}/an
        </div>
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
            onClick={(e) => {
              e.stopPropagation();
              onPin(isPinned ? null : summary.id);
            }}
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
  summary: CitizenBudgetSummaryV2;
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
        {/* Équilibre budgétaire simulé */}
        <div className="card p-5">
          <div className="label mb-3">Solde budgétaire simulé (/an)</div>
          <div
            className={`text-2xl font-semibold tabular-nums ${
              summary.soldeAnnualizedEur < 0
                ? "text-conteste"
                : summary.soldeAnnualizedEur > 0
                  ? "text-capital-biodiv"
                  : "text-encre"
            }`}
          >
            {formatSignedEur(summary.soldeAnnualizedEur)}
          </div>
          <div className="mt-2 space-y-1 text-xs text-encre-muted">
            <div>Dépenses : − {formatEur(summary.depensesAnnualizedEur)}/an</div>
            <div>Recettes : + {formatEur(summary.recettesAnnualizedEur)}/an</div>
            <div className="font-mono text-encre-soft">
              Écart vs officiel : {formatSignedEur(summary.soldeDeltaEur)}/an
            </div>
          </div>
        </div>

        {/* Couverture & divergences */}
        <div className="card p-5">
          <div className="label mb-3">Divergences vs officiel</div>
          <div className="space-y-1.5 text-sm text-encre-soft">
            <div className="flex justify-between">
              <span className="text-encre-muted">Mesures réévaluées (€)</span>
              <span className="font-mono font-medium">
                {summary.overriddenBudgetCount} / {summary.totalMeasures}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-encre-muted">Axes Budget Vert requalifiés</span>
              <span className="font-mono font-medium">{summary.reclassifiedAxesCount}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-encre-muted">Restant non chiffrées</span>
              <span className="font-mono font-medium">{summary.unestimatedCount}</span>
            </div>
          </div>
          <p className="mt-3 text-xs text-encre-muted">
            Toute mesure non modifiée hérite automatiquement du chiffrage officiel.{" "}
            <Link href={`/programme/${slug}/empreinte`} className="underline">
              Voir l&apos;impact Budget Vert →
            </Link>
          </p>
        </div>

        {/* Indicateurs physiques séparés */}
        <div className="card p-5">
          <div className="label mb-3">Indicateurs physiques (Étage 2)</div>
          <div className="space-y-1.5 text-sm">
            <div className="flex justify-between">
              <span className="text-encre-muted">CO₂eq</span>
              <span className="font-mono text-capital-co2">
                {summary.co2Net !== null ? formatCo2Tonnes(summary.co2Net) : "Non quantifié"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-encre-muted">Sols (mandat)</span>
              <span className="font-mono text-capital-sols">
                {summary.solsNet !== null ? formatSolsHa(summary.solsNet) : "Non quantifié"}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-encre-muted">Eau douce</span>
              <span className="font-mono text-capital-eau">
                {summary.eauNet !== null ? formatEauMm3(summary.eauNet) : "Non quantifié"}
              </span>
            </div>
          </div>
          <p className="mt-3 text-xs text-encre-muted">
            Sans score unique ni compensation entre axes.
          </p>
        </div>
      </div>
    </div>
  );
}
