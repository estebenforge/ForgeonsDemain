"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";

export type ProgramSection =
  | "programme"
  | "budget"
  | "empreinte"
  | "debats"
  | "propositions"
  | "versions"
  | "premiers-jours"
  | "top-mesures"
  | "attestations"
  | "simuler"
  | "communaute";

const PRIMARY_TABS: { key: ProgramSection; seg: string; label: string; supportsDraft?: boolean }[] = [
  { key: "programme", seg: "", label: "Programme", supportsDraft: true },
  { key: "budget", seg: "budget", label: "Budget", supportsDraft: true },
  { key: "empreinte", seg: "empreinte", label: "Écologie", supportsDraft: true },
  { key: "debats", seg: "debats", label: "Débats" },
  { key: "propositions", seg: "propositions", label: "Propositions" },
  { key: "versions", seg: "versions", label: "Versions" },
];

const SECONDARY_ITEMS: { key: ProgramSection; seg: string; label: string; description: string }[] = [
  {
    key: "premiers-jours",
    seg: "premiers-jours",
    label: "Premiers jours",
    description: "Calendrier Jour 1, Semaine 1 et 100 jours",
  },
  {
    key: "top-mesures",
    seg: "top-mesures",
    label: "Top mesures",
    description: "Classement par étoiles et attestations",
  },
  {
    key: "attestations",
    seg: "attestations",
    label: "Attestations",
    description: "Avis sourcés d'auditeurs indépendants",
  },
  {
    key: "simuler",
    seg: "simuler",
    label: "Simulations citoyennes",
    description: "Chiffrages alternatifs de la communauté",
  },
];

export function ProgramNavTabs({
  slug,
  programId,
  active,
  draftQuery = false,
  canManageTeam = false,
  previewQuery,
}: {
  slug: string;
  programId: string;
  active: ProgramSection;
  draftQuery?: boolean;
  canManageTeam?: boolean;
  previewQuery?: string;
}) {
  const [moreOpen, setMoreOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    function onOutside(e: MouseEvent) {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMoreOpen(false);
      }
    }
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setMoreOpen(false);
    }
    if (moreOpen) {
      document.addEventListener("mousedown", onOutside);
      document.addEventListener("keydown", onKey);
    }
    return () => {
      document.removeEventListener("mousedown", onOutside);
      document.removeEventListener("keydown", onKey);
    };
  }, [moreOpen]);

  const suffix = (supportsDraft?: boolean) => {
    if (previewQuery) return `?preview=${encodeURIComponent(previewQuery)}`;
    if (supportsDraft && draftQuery) return "?draft=1";
    return "";
  };

  const activeSecondary = SECONDARY_ITEMS.find((i) => i.key === active);
  const isTeamActive = active === "communaute";
  const moreActive = Boolean(activeSecondary || isTeamActive);
  const moreLabel = isTeamActive
    ? "Équipe & rôles"
    : activeSecondary
      ? activeSecondary.label
      : "Plus";

  return (
    <nav
      aria-label="Navigation du programme"
      className="-mb-px flex items-center gap-1"
    >
      <div className="flex min-w-0 items-center gap-1 overflow-x-auto">
        {PRIMARY_TABS.map((tab) => {
          const href = `${tab.seg ? `/programme/${slug}/${tab.seg}` : `/programme/${slug}`}${suffix(tab.supportsDraft)}`;
          const isActive = active === tab.key;
          return (
            <Link
              key={tab.key}
              href={href}
              aria-current={isActive ? "page" : undefined}
              className={`shrink-0 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors sm:text-sm ${
                isActive
                  ? "border-encre text-encre"
                  : "border-transparent text-encre-muted hover:border-trait hover:text-encre"
              }`}
            >
              {tab.label}
            </Link>
          );
        })}
      </div>

      {/* Menu secondaire compact — hors du conteneur overflow-x-auto pour ne jamais rogner le panneau */}
      <div className="relative ml-1 shrink-0" ref={menuRef}>
        <button
          type="button"
          onClick={() => setMoreOpen((o) => !o)}
          aria-expanded={moreOpen}
          aria-haspopup="menu"
          className={`flex items-center gap-1 border-b-2 px-3 py-2.5 text-xs font-medium transition-colors sm:text-sm ${
            moreActive
              ? "border-encre text-encre"
              : "border-transparent text-encre-muted hover:border-trait hover:text-encre"
          }`}
        >
          <span>{moreLabel}</span>
          <span aria-hidden className="text-[10px] opacity-70">
            ▾
          </span>
        </button>

        {moreOpen && (
          <div
            role="menu"
            className="absolute right-0 top-full z-50 mt-1 w-64 rounded-card border border-trait bg-surface p-1.5 shadow-lg sm:left-0 sm:right-auto"
          >
            {SECONDARY_ITEMS.map((item) => {
              const isCurrent = active === item.key;
              return (
                <Link
                  key={item.key}
                  href={`/programme/${slug}/${item.seg}${suffix(item.key === "premiers-jours")}`}
                  onClick={() => setMoreOpen(false)}
                  className={`block rounded-md px-3 py-2 transition-colors ${
                    isCurrent ? "bg-creme-200/80 text-encre" : "hover:bg-creme-100"
                  }`}
                >
                  <div className="text-xs font-medium text-encre">{item.label}</div>
                  <div className="text-[11px] text-encre-muted">{item.description}</div>
                </Link>
              );
            })}

            <div className="my-1 border-t border-trait" />
            <Link
              href={`/programme/${slug}/imprimer${suffix(true)}`}
              onClick={() => setMoreOpen(false)}
              className="block rounded-md px-3 py-2 hover:bg-creme-100"
            >
              <div className="text-xs font-medium text-encre">Imprimer / Export PDF</div>
              <div className="text-[11px] text-encre-muted">Version mise en page complète</div>
            </Link>

            {canManageTeam && (
              <>
                <div className="my-1 border-t border-trait" />
                <Link
                  href={`/editeur/${programId}/communaute`}
                  onClick={() => setMoreOpen(false)}
                  className={`block rounded-md px-3 py-2 transition-colors ${
                    isTeamActive ? "bg-creme-200/80 text-encre" : "hover:bg-creme-100"
                  }`}
                >
                  <div className="text-xs font-medium text-encre">Équipe, rôles &amp; commissions</div>
                  <div className="text-[11px] text-encre-muted">
                    Membres, référents de blocs, gestionnaire budget et votes
                  </div>
                </Link>
              </>
            )}
          </div>
        )}
      </div>
    </nav>
  );
}
