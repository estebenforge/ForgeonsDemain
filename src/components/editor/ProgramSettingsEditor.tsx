"use client";

import { useState } from "react";
import type { Visibility } from "@/types";

// Réglages du programme : renommer, résumé, visibilité. (Le slug d'URL reste
// stable au renommage pour ne pas casser les liens existants.)
export function ProgramSettingsEditor({
  title,
  resume,
  visibility,
  slug,
  saving,
  onSave,
}: {
  title: string;
  resume: string;
  visibility: Visibility;
  slug: string;
  saving: boolean;
  onSave: (patch: { title: string; resume: string; visibility: Visibility }) => void;
}) {
  const [t, setT] = useState(title);
  const [r, setR] = useState(resume);
  const [v, setV] = useState<Visibility>(visibility);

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
          Passer en public est quasi-irréversible (surtout si des forks existent).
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
    </div>
  );
}
