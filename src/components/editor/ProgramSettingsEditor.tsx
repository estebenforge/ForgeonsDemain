"use client";

import { useState, useTransition } from "react";
import type { Visibility } from "@/types";
import {
  generatePreviewTokenAction,
  revokePreviewTokenAction,
} from "@/app/(app)/editeur/[programId]/actions";

// Réglages du programme : renommer, résumé, visibilité, et lien de prévisualisation sous embargo.
export function ProgramSettingsEditor({
  programId,
  title,
  resume,
  visibility,
  slug,
  hasActivePreviewToken,
  previewTokenExpiresAt,
  saving,
  onSave,
}: {
  programId: string;
  title: string;
  resume: string;
  visibility: Visibility;
  slug: string;
  hasActivePreviewToken?: boolean;
  previewTokenExpiresAt?: string;
  saving: boolean;
  onSave: (patch: { title: string; resume: string; visibility: Visibility }) => void;
}) {
  const [t, setT] = useState(title);
  const [r, setR] = useState(resume);
  const [v, setV] = useState<Visibility>(visibility);

  const [ttlHours, setTtlHours] = useState<number>(72);
  const [activeToken, setActiveToken] = useState(Boolean(hasActivePreviewToken));
  const [expiresAt, setExpiresAt] = useState<string | undefined>(previewTokenExpiresAt);
  const [generatedPath, setGeneratedPath] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [pendingToken, startToken] = useTransition();

  function generatePreview() {
    startToken(async () => {
      const res = await generatePreviewTokenAction({ programId, slug, ttlHours });
      if (res.ok) {
        setActiveToken(true);
        setExpiresAt(res.expiresAt);
        setGeneratedPath(res.path);
        setCopied(false);
      }
    });
  }

  function revokePreview() {
    startToken(async () => {
      await revokePreviewTokenAction({ programId });
      setActiveToken(false);
      setExpiresAt(undefined);
      setGeneratedPath(null);
    });
  }

  function copyLink() {
    if (!generatedPath || typeof window === "undefined") return;
    const full = `${window.location.origin}${generatedPath}`;
    navigator.clipboard?.writeText(full).then(() => setCopied(true)).catch(() => {});
  }

  return (
    <div className="space-y-5">
      <div className="label">Réglages du programme</div>
      <div className="card p-5">
        <div className="label mb-1">Nom du programme</div>
        <input
          className="field text-base font-medium"
          value={t}
          onChange={(e) => setT(e.target.value)}
        />
        <p className="mt-1 text-xs text-encre-muted">
          L&apos;adresse publique <code className="rounded bg-creme-300 px-1">/{slug}</code>{" "}
          ne change pas au renommage (les liens restent valides).
        </p>

        <div className="label mb-1 mt-4">Résumé (découverte)</div>
        <input
          className="field"
          value={r}
          onChange={(e) => setR(e.target.value)}
          placeholder="Programme écologiste territorial — 4 blocs, 68 mesures."
        />

        <div className="label mb-1 mt-4">Visibilité</div>
        <div className="flex w-fit overflow-hidden rounded-full border border-trait text-sm">
          {(["prive", "public"] as Visibility[]).map((opt) => (
            <button
              key={opt}
              onClick={() => setV(opt)}
              className={`px-4 py-1.5 ${v === opt ? "bg-encre text-creme-50" : "text-encre-soft"}`}
            >
              {opt === "prive" ? "Privé" : "Public"}
            </button>
          ))}
        </div>
        <p className="mt-1 text-xs text-encre-muted">
          Passer en public rend le programme visible sur Découverte. Tant qu&apos;il est privé,
          seuls les membres et les détenteurs d&apos;un lien sous embargo peuvent le consulter.
        </p>

        <div className="mt-4 flex justify-end">
          <button
            className="btn btn-primary"
            disabled={saving || t.trim().length === 0}
            onClick={() => onSave({ title: t.trim(), resume: r.trim(), visibility: v })}
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>

      {/* Lien de prévisualisation privée sous embargo */}
      <div className="card p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="label">Prévisualisation privée (embargo presse / relecteurs)</div>
            <p className="mt-1 text-xs text-encre-muted">
              Partagez un lien secret temporaire en lecture seule pour faire relire un brouillon
              privé avant sa publication. Seule l&apos;empreinte SHA-256 est stockée en base.
            </p>
          </div>
          {activeToken && (
            <span className="rounded-full border border-verifie/40 bg-verifie/10 px-2.5 py-0.5 text-xs text-verifie">
              Lien actif
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            className="field text-xs"
            value={ttlHours}
            onChange={(e) => setTtlHours(Number(e.target.value))}
          >
            <option value={24}>Valable 24 heures</option>
            <option value={72}>Valable 72 heures</option>
            <option value={168}>Valable 7 jours</option>
            <option value={720}>Valable 30 jours</option>
          </select>
          <button
            type="button"
            disabled={pendingToken}
            onClick={generatePreview}
            className="btn btn-primary px-3 py-1.5 text-xs"
          >
            {pendingToken
              ? "Génération…"
              : activeToken
                ? "↻ Régénérer un nouveau lien"
                : "+ Générer un lien sous embargo"}
          </button>
          {activeToken && (
            <button
              type="button"
              disabled={pendingToken}
              onClick={revokePreview}
              className="btn border-conteste-border bg-conteste-bg px-3 py-1.5 text-xs text-conteste"
            >
              Révoquer
            </button>
          )}
        </div>

        {expiresAt && activeToken && (
          <p className="text-xs text-encre-ghost">
            Expire le {new Date(expiresAt).toLocaleString("fr-FR")}.
          </p>
        )}

        {generatedPath && (
          <div className="rounded-lg border border-or-border bg-or-bg/30 p-3 text-xs space-y-2">
            <div className="font-medium text-encre">
              Copiez ce lien maintenant (il ne sera plus réaffiché après rechargement) :
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <code className="flex-1 overflow-x-auto rounded bg-surface px-2 py-1 font-mono text-[11px]">
                {generatedPath}
              </code>
              <button type="button" onClick={copyLink} className="btn px-2.5 py-1 text-xs">
                {copied ? "✓ Copié" : "Copier l'URL complète"}
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
