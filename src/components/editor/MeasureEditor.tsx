"use client";

import { useState } from "react";
import type {
  CapitalValue,
  IndicativeCosting,
  Measure,
  MeasureStatus,
  SmartObjective,
  Source,
} from "@/types";
import type { MeasurePatch } from "@/lib/db/tree-ops";
import { MEASURE_STATUS_LABELS, MEASURE_STATUS_ORDER } from "@/lib/permissions";
import { IndicatifTag, StarCount } from "@/components/ui";
import { SourcesEditor } from "@/components/SourcesEditor";
import { DeleteButton } from "./DeleteButton";

// Édition · Mesure (wireframe 01). Titre + corps + double chiffrage indicatif
// (1 champ € + 1 champ par capital, JAMAIS additionnés) + objectif SMART optionnel
// + bascule mesure clé ★. Les champs sont contrôlés : « Enregistrer » persiste
// l'état courant dans la source de vérité.
export function MeasureEditor({
  measure,
  isKey,
  saving,
  onToggleKey,
  onChange,
  onSave,
  onDelete,
}: {
  measure: Measure;
  isKey: boolean;
  saving: boolean;
  onToggleKey: () => void;
  onChange: (patch: MeasurePatch) => void;
  // Enregistrement : on envoie l'état complet, SANS `undefined` (qui ne survit pas
  // à la sérialisation d'une Server Action). `smart: null` = pas d'objectif ;
  // `detach` = le contenu a changé → la mesure perd sa mention « piochée dans ».
  onSave: (input: {
    title: string;
    body: string;
    status: MeasureStatus;
    costing: IndicativeCosting;
    smart: SmartObjective | null;
    detach: boolean;
    sources: Source[];
  }) => void;
  onDelete: () => void;
}) {
  const [smartOn, setSmartOn] = useState(Boolean(measure.smart));
  // Instantané au dernier enregistrement : sert à détecter un changement de
  // CONTENU (titre, corps ou objectifs SMART). Seul un ajustement du CHIFFRAGE
  // conserve la mention « piochée dans » ; toute autre modif la détache.
  const [saved, setSaved] = useState({
    title: measure.title,
    body: measure.body,
    smart: JSON.stringify(measure.smart ?? null),
  });

  // Extrait la valeur numérique d'une chaîne de saisie libre (ex. "−3,1 Md€" → -3.1,
  // "n/a" → undefined). Utilisé pour tenir `CapitalValue.value` synchronisé avec
  // `display` afin que sumMeasures() et computeMacroBudget() aient des données réelles.
  function parseCapitalValue(display: string): number | undefined {
    const s = display
      .replace(/[−−–]/g, "-") // tirets typographiques → ASCII
      .replace(/\s/g, "")               // espaces
      .replace(/[Mmd€Kkb]/gi, "")       // unités
      .replace(/,/g, ".");               // décimal français
    const n = parseFloat(s);
    return Number.isFinite(n) ? n : undefined;
  }

  const capField = (
    key: keyof IndicativeCosting,
    label: string,
    tone = "text-encre",
  ) => (
    <div>
      <div className="label mb-1">{label}</div>
      <input
        className={`field ${tone}`}
        value={measure.costing[key].display}
        onChange={(e) =>
          onChange({
            costing: {
              ...measure.costing,
              [key]: {
                display: e.target.value,
                value: parseCapitalValue(e.target.value),
              } as CapitalValue,
            },
          })
        }
      />
    </div>
  );

  const smart: SmartObjective = measure.smart ?? {
    indicateur: "",
    valeurCible: "",
    echeance: "",
    pointDepart: "",
  };
  const patchSmart = (p: Partial<SmartObjective>) =>
    onChange({ smart: { ...smart, ...p } });

  function save() {
    const nextSmart: SmartObjective | null = smartOn ? measure.smart ?? null : null;
    // Contenu modifié = titre, corps ou objectifs ; seul un ajustement du
    // chiffrage seul conserve la mention « piochée dans ».
    const contentChanged =
      measure.title.trim() !== saved.title.trim() ||
      measure.body !== saved.body ||
      JSON.stringify(nextSmart) !== saved.smart;
    onSave({
      title: measure.title,
      body: measure.body,
      status: measure.status ?? "idee",
      costing: measure.costing,
      smart: nextSmart,
      detach: contentChanged,
      sources: measure.sources ?? [],
    });
    setSaved({
      title: measure.title.trim(),
      body: measure.body,
      smart: JSON.stringify(nextSmart),
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="label">Édition · Mesure</div>
        <button
          onClick={onToggleKey}
          className={`inline-flex items-center gap-2 rounded-full border px-3 py-1.5 text-sm transition-colors ${
            isKey
              ? "border-or-border bg-or-bg text-or"
              : "border-trait bg-surface text-encre-muted"
          }`}
        >
          ★ Mesure clé
          <span
            className={`inline-block h-4 w-7 rounded-full ${isKey ? "bg-or" : "bg-encre-ghost"} relative`}
          >
            <span
              className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${isKey ? "left-3.5" : "left-0.5"}`}
            />
          </span>
        </button>
      </div>

      {measure.copiedFrom && (
        <div className="rounded-lg border border-or-border bg-or-bg/40 px-3 py-2 text-xs text-encre-soft">
          ⧉ Piochée dans « {measure.copiedFrom.programTitle} ». Seul l&apos;ajustement du
          <b> chiffrage</b> conserve le crédit ; modifier le titre, le corps ou les
          objectifs la détache de sa source (la mention disparaît, elle devient la vôtre).
        </div>
      )}

      <div className="card p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="label">Statut éditorial (atelier)</div>
          <div className="flex flex-wrap gap-1.5">
            {MEASURE_STATUS_ORDER.map((st) => {
              const active = (measure.status ?? "idee") === st;
              return (
                <button
                  key={st}
                  type="button"
                  onClick={() => onChange({ status: st })}
                  className={`rounded-full border px-2.5 py-1 text-xs transition ${
                    active
                      ? "border-encre bg-encre text-creme-50"
                      : "border-trait bg-creme-100 text-encre-muted hover:border-encre-muted"
                  }`}
                >
                  {MEASURE_STATUS_LABELS[st]}
                </button>
              );
            })}
          </div>
        </div>

        <div className="label mb-1">Titre de la mesure</div>
        <input
          className="field text-base font-medium"
          value={measure.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />

        <div className="label mb-1 mt-4">Corps de la mesure</div>
        <textarea
          className="field min-h-[90px]"
          value={measure.body}
          onChange={(e) => onChange({ body: e.target.value })}
        />
      </div>

      <div className="card p-5">
        <div className="flex items-center gap-2">
          <span className="font-medium">Chiffrage indicatif</span>
          <IndicatifTag />
        </div>
        <p className="mt-1 text-xs text-encre-muted">
          Indicatif — l&apos;équilibre réel se calcule sur les pages Budget et
          Empreinte. Aucune compensation entre capitaux.
        </p>
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-5">
          {capField("budget", "Budget €")}
          {capField("co2", "CO₂ (t eq)", "text-capital-co2")}
          {capField("sols", "Sols (m²)", "text-capital-sols")}
          {capField("biodiversite", "Biodiversité", "text-capital-biodiv")}
          {capField("eau", "Eau", "text-capital-eau")}
        </div>
      </div>

      <div className="card p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-medium">Objectif SMART</span>
            <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[11px] text-encre-muted">
              Optionnel
            </span>
          </div>
          <button
            onClick={() => {
              const next = !smartOn;
              setSmartOn(next);
              if (!next) onChange({ smart: undefined });
              else patchSmart({});
            }}
            className={`inline-block h-4 w-7 rounded-full ${smartOn ? "bg-encre" : "bg-encre-ghost"} relative`}
            aria-label="Activer l'objectif SMART"
          >
            <span
              className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${smartOn ? "left-3.5" : "left-0.5"}`}
            />
          </button>
        </div>
        {smartOn && (
          <>
            <p className="mt-1 text-xs text-encre-muted">
              Spécifique · Mesurable · Atteignable · Réaliste · Temporel — un objectif
              chiffré et un délai.
            </p>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <div className="label mb-1">Indicateur</div>
                <input
                  className="field"
                  value={smart.indicateur}
                  onChange={(e) => patchSmart({ indicateur: e.target.value })}
                  placeholder="ex. passoires rénovées"
                />
              </div>
              <div>
                <div className="label mb-1">Valeur cible</div>
                <input
                  className="field"
                  value={smart.valeurCible}
                  onChange={(e) => patchSmart({ valeurCible: e.target.value })}
                  placeholder="700 000 / an"
                />
              </div>
              <div>
                <div className="label mb-1">Échéance (délai)</div>
                <input
                  className="field"
                  value={smart.echeance}
                  onChange={(e) => patchSmart({ echeance: e.target.value })}
                  placeholder="d'ici 2030"
                />
              </div>
              <div className="sm:col-span-3">
                <div className="label mb-1">Point de départ (référence)</div>
                <input
                  className="field"
                  value={smart.pointDepart ?? ""}
                  onChange={(e) => patchSmart({ pointDepart: e.target.value })}
                  placeholder="380 000 / an (2025)"
                />
              </div>
            </div>
          </>
        )}
      </div>

      <div className="card p-5">
        <SourcesEditor
          sources={measure.sources}
          onChange={(sources) => onChange({ sources })}
        />
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <StarCount n={measure.stars} />
          <DeleteButton label="cette mesure" onDelete={onDelete} />
        </div>
        <div className="flex items-center gap-2">
          <button className="btn">Historique</button>
          <button className="btn">Voir propositions · 2</button>
          <button className="btn btn-primary" onClick={save} disabled={saving}>
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </div>
  );
}
