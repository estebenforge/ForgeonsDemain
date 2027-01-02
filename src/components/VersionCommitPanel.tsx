"use client";

import { useState, useTransition } from "react";
import type { Visibility } from "@/types";
import { nextVersion, normalizeVersion } from "@/lib/diff";
import { commitVersionAction } from "@/app/(app)/editeur/[programId]/actions";

const PRESETS = [
  { label: "+0.01", value: 0.01, desc: "Correctif" },
  { label: "+0.1", value: 0.1, desc: "Mineure" },
  { label: "+1.0", value: 1.0, desc: "Majeure" },
];

export function VersionCommitPanel({
  programId,
  slug,
  currentVersion,
  visibility = "public",
  isOwner = false,
  onClose,
  onCommit,
}: {
  programId: string;
  slug: string;
  currentVersion: string;
  visibility?: Visibility;
  isOwner?: boolean;
  onClose: () => void;
  onCommit?: (
    newVersion: string,
    meta?: { versionId?: string; published?: boolean; madePublic?: boolean },
  ) => void;
}) {
  const [increment, setIncrement] = useState(0.01);
  const [customInput, setCustomInput] = useState("");
  const [useCustom, setUseCustom] = useState(false);
  const [message, setMessage] = useState("");
  const [publishNow, setPublishNow] = useState(true);
  const [makePublic, setMakePublic] = useState(false);
  const [committing, startCommit] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const normalizedCurrent = normalizeVersion(currentVersion);
  const effectiveIncrement = useCustom
    ? parseFloat(customInput.replace(",", ".")) || 0.01
    : increment;
  const nextVer = nextVersion(normalizedCurrent, effectiveIncrement);

  function commit() {
    setError(null);
    startCommit(async () => {
      try {
        const res = await commitVersionAction({
          programId,
          slug,
          increment: effectiveIncrement,
          message: message.trim() || undefined,
          publish: publishNow,
          makePublic: visibility === "prive" && isOwner && publishNow && makePublic,
        });
        if (res.ok) {
          setDone(true);
          onCommit?.(nextVer, {
            versionId: res.versionId,
            published: publishNow,
            madePublic: res.madePublic,
          });
          setTimeout(onClose, 1500);
        }
      } catch (err) {
        setError(
          err instanceof Error
            ? err.message
            : "Impossible de valider cette version pour le moment.",
        );
      }
    });
  }

  if (done) {
    return (
      <div className="card p-5 text-center text-sm text-verifie">
        ✓ Version {nextVer} validée
      </div>
    );
  }

  return (
    <div className="card p-5 space-y-4">
      <div className="flex items-center justify-between">
        <div className="font-medium">Valider une version</div>
        <button onClick={onClose} className="text-xs text-encre-ghost hover:text-encre">✕</button>
      </div>

      <div className="flex items-center gap-2 text-sm">
        <span className="text-encre-muted">Version actuelle :</span>
        <span className="font-mono font-semibold">v{normalizedCurrent}</span>
        <span className="text-encre-ghost">→</span>
        <span className="font-mono font-semibold text-verifie">v{nextVer}</span>
      </div>

      <div>
        <div className="label mb-2 text-[10px]">Incrément</div>
        <div className="flex flex-wrap gap-1.5">
          {PRESETS.map((p) => (
            <button
              key={p.value}
              onClick={() => { setIncrement(p.value); setUseCustom(false); }}
              className={`rounded border px-3 py-1.5 text-xs transition-colors ${
                !useCustom && increment === p.value
                  ? "border-encre bg-encre text-creme-50"
                  : "border-trait text-encre-muted hover:border-encre-muted"
              }`}
            >
              {p.label} <span className="opacity-60">· {p.desc}</span>
            </button>
          ))}
          <button
            onClick={() => setUseCustom(true)}
            className={`rounded border px-3 py-1.5 text-xs transition-colors ${
              useCustom
                ? "border-encre bg-encre text-creme-50"
                : "border-trait text-encre-muted hover:border-encre-muted"
            }`}
          >
            Personnalisé
          </button>
        </div>
        {useCustom && (
          <input
            type="text"
            className="field mt-2 w-28 font-mono text-sm"
            placeholder="0,15"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            autoFocus
          />
        )}
      </div>

      <div>
        <div className="label mb-1 text-[10px]">
          Message de commit
          <span className="ml-1 font-normal normal-case text-encre-ghost">optionnel</span>
        </div>
        <textarea
          className="field min-h-[56px] text-sm"
          placeholder="Ce qui change dans cette version…"
          value={message}
          onChange={(e) => setMessage(e.target.value)}
        />
      </div>

      <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-trait bg-creme-100/60 p-3 text-xs text-encre-soft">
        <input
          type="checkbox"
          className="mt-0.5"
          checked={publishNow}
          onChange={(e) => {
            setPublishNow(e.target.checked);
            if (!e.target.checked) setMakePublic(false);
          }}
        />
        <span>
          <b className="text-encre">
            {visibility === "prive"
              ? "Définir cette version comme référence figée"
              : "Publier cette version comme référence officielle"}
          </b>
          <span className="mt-0.5 block text-encre-muted">
            {visibility === "prive"
              ? "Votre programme est actuellement en mode privé (invisible sur Découvrir). Cette version figée reste réservée à votre équipe tant que vous ne rendez pas le programme public."
              : "Le public verra cette version figée même pendant vos prochaines modifications de brouillon dans l'éditeur."}
          </span>
        </span>
      </label>

      {visibility === "prive" && isOwner && publishNow && (
        <label className="flex cursor-pointer items-start gap-2 rounded-lg border border-or-border bg-or-bg/40 p-3 text-xs text-encre-soft">
          <input
            type="checkbox"
            className="mt-0.5"
            checked={makePublic}
            onChange={(e) => setMakePublic(e.target.checked)}
          />
          <span>
            <b className="text-encre">
              Rendre le programme public sur Découvrir dès maintenant
            </b>
            <span className="mt-0.5 block text-encre-muted">
              Rend cette version consultable par tous (action quasi-irréversible).
            </span>
          </span>
        </label>
      )}

      {error && (
        <p className="rounded border border-conteste/40 bg-conteste/10 px-3 py-2 text-xs text-conteste">
          {error}
        </p>
      )}

      <div className="flex items-center justify-between gap-2">
        <a
          href={`/programme/${slug}/versions`}
          className="text-xs text-encre-muted hover:underline"
          target="_blank"
          rel="noreferrer"
        >
          Voir l&apos;historique →
        </a>
        <button
          onClick={commit}
          disabled={committing}
          className="btn btn-primary px-4 py-2 text-sm"
        >
          {committing ? "Validation…" : `Valider v${nextVer}`}
        </button>
      </div>
    </div>
  );
}
