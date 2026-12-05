"use client";

import type { Intention } from "@/types";
import type { IntentionPatch } from "@/lib/db/tree-ops";
import { SourcesEditor } from "@/components/SourcesEditor";
import { DeleteButton } from "./DeleteButton";

// Édition · Intention (wireframe 01b). Titre + champ « le sens » (obligatoire) +
// sélecteur radio de la mesure clé ★ (une seule par intention).
export function IntentionEditor({
  intention,
  saving,
  onChange,
  onSave,
  onSelectKey,
  onDelete,
}: {
  intention: Intention;
  saving: boolean;
  onChange: (patch: IntentionPatch) => void;
  onSave: (patch: IntentionPatch) => void;
  onSelectKey: (measureId: string) => void;
  onDelete: () => void;
}) {
  const sensVide = intention.sens.trim().length === 0;

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="label">Édition · Intention</div>
        <DeleteButton label="cette intention (et ses mesures)" onDelete={onDelete} />
      </div>

      <div className="card p-5">
        <div className="label mb-1">Titre de l&apos;intention</div>
        <input
          className="field text-base font-medium"
          value={intention.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />

        <div className="label mb-1 mt-4">Le sens — pourquoi cette intention ?</div>
        <textarea
          className="field min-h-[110px]"
          value={intention.sens}
          onChange={(e) => onChange({ sens: e.target.value })}
        />
        <p
          className={`mt-1 text-xs ${sensVide ? "text-conteste" : "text-encre-muted"}`}
        >
          {sensVide
            ? "⚠ Le champ « le sens » est obligatoire — une intention sans sens est signalée."
            : "Le POURQUOI de l'intention : le récit qui justifie les mesures qui suivent."}
        </p>
        <div className="mt-4">
          <SourcesEditor
            sources={intention.sources}
            onChange={(sources) => onChange({ sources })}
          />
        </div>
        <div className="mt-3 flex justify-end">
          <button
            className="btn btn-primary"
            disabled={saving}
            onClick={() => onSave({ title: intention.title, sens: intention.sens, sources: intention.sources })}
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>

      {/* Sélecteur de la mesure clé */}
      <div className="card p-5">
        <div className="label mb-3">
          Mesures de l&apos;intention · sélecteur de la mesure clé
        </div>
        <div className="space-y-2">
          {intention.measures.map((m) => {
            const key = intention.keyMeasureId === m.id;
            return (
              <button
                key={m.id}
                onClick={() => onSelectKey(m.id)}
                className={`flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-left transition-colors ${
                  key
                    ? "border-or-border bg-or-bg/50"
                    : "border-trait bg-surface hover:border-encre-muted"
                }`}
              >
                <span
                  className={`grid h-4 w-4 place-items-center rounded-full border ${key ? "border-or" : "border-encre-ghost"}`}
                >
                  {key && <span className="h-2 w-2 rounded-full bg-or" />}
                </span>
                <span className={key ? "text-or" : "text-encre-faint"}>
                  {key ? "★" : "–"}
                </span>
                <span className="flex-1 font-medium">{m.title}</span>
                {key && (
                  <span className="text-xs text-encre-muted">mesure clé actuelle</span>
                )}
              </button>
            );
          })}
        </div>
        <p className="mt-3 text-xs text-encre-muted">
          Un seul choix — la mesure clé porte le ★ dans tout le programme (arbre, vue
          publique, Top mesures).
        </p>
      </div>
    </div>
  );
}
