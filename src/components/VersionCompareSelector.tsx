"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import {
  publishVersionAction,
  saveProgramAction,
} from "@/app/(app)/editeur/[programId]/actions";
import type { Visibility } from "@/types";

export interface VersionOption {
  id: string;
  label: string;
}

export function VersionCompareSelector({
  slug,
  options,
  initialFrom,
  initialTo,
}: {
  slug: string;
  options: VersionOption[];
  initialFrom: string;
  initialTo: string;
}) {
  const router = useRouter();
  const [fromId, setFromId] = useState(initialFrom);
  const [toId, setToId] = useState(initialTo);

  if (options.length < 2) return null;

  function applyCompare() {
    if (fromId === toId) return;
    router.push(
      `/programme/${slug}/versions?from=${encodeURIComponent(fromId)}&to=${encodeURIComponent(toId)}`,
    );
  }

  return (
    <div className="card p-4">
      <div className="label mb-2">Comparer deux versions (Diff A ↔ B)</div>
      <div className="flex flex-wrap items-end gap-3">
        <div>
          <div className="mb-1 text-[11px] text-encre-muted">Version A (base)</div>
          <select
            className="field text-sm"
            value={fromId}
            onChange={(e) => setFromId(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="pb-2 text-encre-ghost">→</div>
        <div>
          <div className="mb-1 text-[11px] text-encre-muted">Version B (cible)</div>
          <select
            className="field text-sm"
            value={toId}
            onChange={(e) => setToId(e.target.value)}
          >
            {options.map((o) => (
              <option key={o.id} value={o.id}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <button
          type="button"
          disabled={fromId === toId}
          onClick={applyCompare}
          className="btn btn-primary px-4 py-2 text-xs disabled:opacity-50"
        >
          Comparer A ↔ B
        </button>
      </div>
    </div>
  );
}

export function PublishVersionButton({
  programId,
  slug,
  versionId,
  isCurrentPublished,
  isPrivate = false,
  isOwner = false,
}: {
  programId: string;
  slug: string;
  versionId: string;
  isCurrentPublished: boolean;
  isPrivate?: boolean;
  isOwner?: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  // Si la version est déjà la version publiée active ET que le programme est public
  if (isCurrentPublished && !isPrivate) {
    return (
      <span className="rounded-full border border-verifie/40 bg-verifie/10 px-2.5 py-1 text-xs font-medium text-verifie">
        Version publiée
      </span>
    );
  }

  const willMakePublic = isPrivate && isOwner;
  const label = pending
    ? "Publication…"
    : isCurrentPublished && willMakePublic
      ? "Rendre public sur Découvrir"
      : willMakePublic
        ? "Publier et rendre public"
        : "Publier cette version";

  return (
    <div className="flex flex-col items-end gap-1">
      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            try {
              await publishVersionAction({
                programId,
                slug,
                versionId,
                makePublic: willMakePublic,
              });
              router.refresh();
            } catch (e) {
              setError(
                e instanceof Error ? e.message : "Impossible de publier cette version.",
              );
            }
          });
        }}
        className={`btn px-3 py-1.5 text-xs ${willMakePublic ? "btn-primary" : ""}`}
      >
        {label}
      </button>
      {error && <span className="text-[11px] text-conteste">{error}</span>}
    </div>
  );
}

export function ProgramVisibilityToggle({
  programId,
  slug,
  visibility,
  hasPublishedVersion,
}: {
  programId: string;
  slug: string;
  visibility: Visibility;
  hasPublishedVersion: boolean;
}) {
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);

  const isPrivate = visibility === "prive";
  const nextVisibility: Visibility = isPrivate ? "public" : "prive";

  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-card border border-trait bg-creme-50 px-4 py-3 text-xs">
      <div className="space-y-0.5">
        <div className="font-medium text-encre">
          Visibilité du programme :{" "}
          <span className={isPrivate ? "text-encre-soft" : "text-verifie"}>
            {isPrivate ? "Brouillon privé" : "Public (visible sur Découvrir)"}
          </span>
        </div>
        <p className="text-encre-muted">
          {isPrivate
            ? hasPublishedVersion
              ? "Une version est prête mais le programme reste en accès privé. Rendez-le public pour qu'il apparaisse sur Découvrir."
              : "Seuls les membres de l'équipe peuvent voir ce programme tant qu'il est privé."
            : "Tous les citoyens peuvent consulter la version publiée et proposer des améliorations."}
        </p>
        {error && <p className="text-conteste">{error}</p>}
      </div>

      <button
        type="button"
        disabled={pending}
        onClick={() => {
          setError(null);
          startTransition(async () => {
            try {
              await saveProgramAction({
                programId,
                slug,
                patch: { visibility: nextVisibility },
              });
              router.refresh();
            } catch (e) {
              setError(
                e instanceof Error
                  ? e.message
                  : "Impossible de modifier la visibilité.",
              );
            }
          });
        }}
        className={`btn px-3 py-1.5 text-xs ${isPrivate ? "btn-primary" : ""}`}
      >
        {pending
          ? "Mise à jour…"
          : isPrivate
            ? "Rendre public"
            : "Repasser en privé"}
      </button>
    </div>
  );
}
