import Link from "next/link";
import type { ReactNode } from "react";
import type { Program, Role } from "@/types";
import { canAccessEditor, canEdit } from "@/lib/auth/guards";
import { canEditBudget, ROLE_LABELS } from "@/lib/permissions";
import { normalizeVersion } from "@/lib/diff";
import { ProgramNavTabs, type ProgramSection } from "./ProgramNavTabs";

export function ProgramHeader({
  program,
  active,
  role = null,
  displayVersion,
  isViewingPublished = false,
  wantsDraft = false,
  isPreviewMode = false,
  previewToken,
  draftSwitchBasePath,
  subCrumb,
  actions,
  editAction,
}: {
  program: Pick<Program, "id" | "slug" | "title" | "visibility" | "version" | "publishedVersionId">;
  active: ProgramSection;
  role?: Role | null;
  displayVersion?: string;
  isViewingPublished?: boolean;
  wantsDraft?: boolean;
  isPreviewMode?: boolean;
  previewToken?: string;
  /** Chemin de base pour basculer Publié ↔ Brouillon (ex. `/programme/slug` ou `/programme/slug/budget`). */
  draftSwitchBasePath?: string;
  /** Fil d'Ariane secondaire sur les pages de détail (mesure, débat, proposition, version…). */
  subCrumb?: { label: string; backHref?: string; backLabel?: string };
  /** Actions contextuelles spécifiques à la page (ex. Étoiler, Forker). */
  actions?: ReactNode;
  /** Remplace le bouton « Éditer » par défaut (ex. édition du budget sur la page Budget). */
  editAction?: ReactNode;
}) {
  const canEditor = canAccessEditor(role);
  const canBudget = canEditBudget(role);
  const canSeeDraftSwitch =
    Boolean(program.publishedVersionId) &&
    Boolean(draftSwitchBasePath) &&
    (canEdit(role) || canBudget);
  const canManageTeam =
    role === "proprietaire" || role === "collaborateur" || role === "moderateur";

  const versionStr = normalizeVersion(displayVersion ?? program.version);
  const isPrivate = program.visibility === "prive";
  const parentHref = isPrivate ? "/mes-programmes" : "/decouvrir";
  const parentLabel = isPrivate ? "Mes programmes" : "Découvrir";

  return (
    <div className="border-b border-trait bg-surface">
      <div className="mx-auto max-w-6xl px-4 pt-5 sm:px-6">
        {/* Fil d'Ariane + statut */}
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-encre-muted">
          <div className="flex flex-wrap items-center gap-1.5">
            <Link href={parentHref} className="hover:text-encre hover:underline">
              {parentLabel}
            </Link>
            <span aria-hidden>/</span>
            {subCrumb ? (
              <>
                <Link
                  href={`/programme/${program.slug}${wantsDraft ? "?draft=1" : ""}`}
                  className="hover:text-encre hover:underline"
                >
                  {program.title}
                </Link>
                {subCrumb.backHref && subCrumb.backLabel && (
                  <>
                    <span aria-hidden>/</span>
                    <Link href={subCrumb.backHref} className="hover:text-encre hover:underline">
                      {subCrumb.backLabel}
                    </Link>
                  </>
                )}
                <span aria-hidden>/</span>
                <span className="font-medium text-encre">{subCrumb.label}</span>
              </>
            ) : (
              <span className="font-medium text-encre">{program.title}</span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {isPrivate ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-trait bg-creme-100 px-2.5 py-0.5 text-[11px] font-medium text-encre-soft">
                <span className="h-1.5 w-1.5 rounded-full bg-encre-muted" />
                Brouillon privé · v{versionStr}
              </span>
            ) : isViewingPublished ? (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-verifie/30 bg-verifie/10 px-2.5 py-0.5 text-[11px] font-medium text-verifie">
                <span className="h-1.5 w-1.5 rounded-full bg-verifie" />
                Publié · v{versionStr}
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 rounded-full border border-or-border bg-or-bg/60 px-2.5 py-0.5 text-[11px] font-medium text-or">
                <span className="h-1.5 w-1.5 rounded-full bg-or" />
                Brouillon · v{versionStr}
              </span>
            )}
            {role && (
              <span className="rounded-full border border-trait px-2 py-0.5 text-[11px] text-encre-muted">
                {ROLE_LABELS[role]}
              </span>
            )}
          </div>
        </div>

        {/* Ligne titre + contrôles principaux */}
        <div className="mt-2.5 flex flex-wrap items-center justify-between gap-3 pb-3">
          <div className="min-w-0">
            <Link
              href={`/programme/${program.slug}${wantsDraft ? "?draft=1" : ""}`}
              className="block truncate text-xl font-semibold tracking-tight text-encre hover:underline sm:text-2xl"
            >
              {program.title}
            </Link>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Bascule Publié / Brouillon sobre et uniforme */}
            {canSeeDraftSwitch && draftSwitchBasePath && (
              <div
                role="group"
                aria-label="Version affichée"
                className="inline-flex overflow-hidden rounded-md border border-trait bg-creme-100 p-0.5 text-xs"
              >
                <Link
                  href={draftSwitchBasePath}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    !wantsDraft
                      ? "bg-surface text-encre shadow-sm"
                      : "text-encre-muted hover:text-encre"
                  }`}
                >
                  Publié
                </Link>
                <Link
                  href={`${draftSwitchBasePath}?draft=1`}
                  className={`rounded px-2.5 py-1 font-medium transition-colors ${
                    wantsDraft
                      ? "bg-surface text-encre shadow-sm"
                      : "text-encre-muted hover:text-encre"
                  }`}
                >
                  Brouillon
                </Link>
              </div>
            )}

            {actions}

            {editAction !== undefined ? (
              editAction
            ) : (
              <>
                {canEditor && (
                  <Link
                    href={`/editeur/${program.id}`}
                    className="btn btn-primary px-3 py-1.5 text-xs font-medium"
                  >
                    Éditer
                  </Link>
                )}

                {!canEditor && canBudget && active !== "budget" && (
                  <Link
                    href={`/programme/${program.slug}/budget?draft=1`}
                    className="btn btn-primary px-3 py-1.5 text-xs font-medium"
                  >
                    Gérer le budget
                  </Link>
                )}
              </>
            )}
          </div>
        </div>

        {/* Bandeau prévisualisation embargo (si présent) */}
        {isPreviewMode && (
          <div className="mb-3 rounded-md border border-or-border bg-or-bg/40 px-3.5 py-2 text-xs text-encre">
            <b>Prévisualisation privée (sous embargo)</b> — Lecture seule via lien temporaire.
          </div>
        )}

        {/* Barre d'onglets unifiée */}
        <ProgramNavTabs
          slug={program.slug}
          programId={program.id}
          active={active}
          draftQuery={wantsDraft}
          canManageTeam={canManageTeam}
          previewQuery={previewToken}
        />
      </div>
    </div>
  );
}
