"use client";

import { useMemo, useState, type ReactNode } from "react";
import Link from "next/link";
import { StarCount, VerifBadge } from "@/components/ui";
import { ForgeonsLogo } from "@/components/icons";
import type { Badge } from "@/types";

export interface DiscoverRow {
  slug: string;
  title: string;
  resume: string;
  stars: number;
  forks: number;
  ownerName?: string;
  ownerBadge?: Badge;
  ownerVerified?: boolean;
  soldeLabel: string;
  nbBlocs: number;
  nbMesures: number;
  themes: string[];
  haystack: string; // texte pré-normalisé (titre + résumé + auteur + mesures + blocs)
}

const FILTRES = [
  "Tous",
  "Écologie",
  "Fiscalité",
  "Candidats vérifiés",
  "Les plus forkés",
] as const;

// Recherche + filtres de la page Découvrir. La page reste statique (SSG) : toutes
// les données sont chargées côté serveur puis filtrées CÔTÉ CLIENT ici.
export function DiscoverList({
  rows,
  newButton,
}: {
  rows: DiscoverRow[];
  newButton?: ReactNode;
}) {
  const [q, setQ] = useState("");
  const [filtre, setFiltre] = useState<(typeof FILTRES)[number]>("Tous");

  const filtered = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let out = rows.filter((r) => (needle ? r.haystack.includes(needle) : true));

    if (filtre === "Candidats vérifiés") {
      out = out.filter((r) => r.ownerVerified && r.ownerBadge === "candidat");
    } else if (filtre === "Les plus forkés") {
      out = [...out].sort((a, b) => b.forks - a.forks);
    } else if (filtre === "Écologie" || filtre === "Fiscalité") {
      const t = filtre.toLowerCase();
      out = out.filter((r) => r.themes.some((th) => th.toLowerCase().includes(t)));
    }
    return out;
  }, [rows, q, filtre]);

  return (
    <>
      <div className="card p-6">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <ForgeonsLogo className="mt-0.5 h-9 w-9 shrink-0" />
            <div>
              <h1 className="text-xl font-semibold">Forgeons demain !</h1>
              <p className="mt-1 text-sm text-encre-muted">
                Construisez votre programme en atelier privé, chiffrez-le en euros et sur les
                6&nbsp;axes du Budget Vert, puis publiez-le de façon transparente et versionnée.
              </p>
            </div>
          </div>
          {newButton}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          <div className="relative min-w-[200px] flex-1">
            <label htmlFor="discover-search" className="sr-only">
              Rechercher un programme, un parti, une mesure
            </label>
            <input
              id="discover-search"
              name="q"
              type="search"
              className="field"
              placeholder="Rechercher un programme, un parti, une mesure…"
              value={q}
              onChange={(e) => setQ(e.target.value)}
            />
          </div>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {FILTRES.map((f) => (
            <button
              key={f}
              onClick={() => setFiltre(f)}
              className={`pill ${f === filtre ? "pill-active" : ""}`}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-6 label">
        Programmes · {filtered.length}
        {filtered.length !== rows.length ? ` / ${rows.length}` : ""}
      </div>
      <div className="mt-3 space-y-4">
        {filtered.map((r) => (
          <Link
            key={r.slug}
            href={`/programme/${r.slug}`}
            className="card block p-5 transition-colors hover:border-encre-muted"
          >
            <div className="flex items-start gap-4">
              <div className="grid h-11 w-11 shrink-0 place-items-center rounded-lg border border-trait bg-creme-100 font-semibold text-encre-soft">
                {r.title.trim().charAt(0).toUpperCase()}
              </div>
              <div className="flex-1">
                <div className="flex flex-wrap items-center gap-2">
                  <h3 className="font-semibold">{r.title}</h3>
                  {r.ownerBadge && (
                    <VerifBadge badge={r.ownerBadge} verified={Boolean(r.ownerVerified)} />
                  )}
                </div>
                <p className="mt-1 text-sm text-encre-muted">{r.resume}</p>
                <div className="mt-3 flex flex-wrap items-center gap-3 text-xs">
                  <StarCount n={r.stars} />
                  <span className="text-encre-muted">
                    {r.forks} fork{r.forks > 1 ? "s" : ""}
                  </span>
                  <span className="text-encre-muted">
                    Solde {r.soldeLabel} · 6 axes Budget Vert
                  </span>
                  <span className="text-encre-ghost">
                    {r.nbBlocs} bloc{r.nbBlocs > 1 ? "s" : ""} · {r.nbMesures} mesure
                    {r.nbMesures > 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </div>
          </Link>
        ))}
        {filtered.length === 0 && (
          <div className="card flex flex-wrap items-center justify-between gap-3 p-6 text-sm text-encre-muted">
            <span>
              Aucun programme ne correspond à « {q} »
              {filtre !== "Tous" ? ` (filtre : ${filtre})` : ""}.
            </span>
            <button
              type="button"
              onClick={() => {
                setQ("");
                setFiltre("Tous");
              }}
              className="btn px-3 py-1.5 text-xs"
            >
              Réinitialiser
            </button>
          </div>
        )}
      </div>
    </>
  );
}
