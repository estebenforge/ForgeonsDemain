"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { savePremiersJoursAction } from "@/app/(app)/editeur/[programId]/actions";
import {
  BUDGET_VERT_AXES,
  computeBudgetV2,
  computeEmpreinteV2,
  formatCo2Tonnes,
  formatEauMm3,
  formatEur,
  formatSignedEur,
  formatSolsHa,
  type MeasureCostingInputV2,
} from "@/lib/chiffrage/v2";
import type { PremiersJoursPhase } from "@/types";

export interface PremiersJoursDraftItem {
  measureId?: string;
  label: string;
  blocLabel: string;
  isKey?: boolean;
  phase: PremiersJoursPhase;
  vehicule: string;
}

export interface MeasurePickerOption {
  id: string;
  title: string;
  blocTitle: string;
  isKey: boolean;
}

const PHASES: { key: PremiersJoursPhase; titre: string; sous: string }[] = [
  { key: "jour-1", titre: "Jour 1", sous: "décrets & signaux immédiats" },
  { key: "semaine-1", titre: "Semaine 1", sous: "lancements & saisines" },
  { key: "cent-jours", titre: "100 jours", sous: "textes structurants" },
];

const VEHICULES = [
  "Décret",
  "Arrêté",
  "Circulaire",
  "Saisine / Mission",
  "Projet de loi",
  "PLF / PLFR",
  "Délibération",
];

export function PremiersJoursEditorClient({
  programId,
  slug,
  canEdit,
  initialItems,
  allMeasures,
  costingInputs,
}: {
  programId: string;
  slug: string;
  canEdit: boolean;
  initialItems: PremiersJoursDraftItem[];
  allMeasures: MeasurePickerOption[];
  costingInputs: MeasureCostingInputV2[];
}) {
  const router = useRouter();
  const [items, setItems] = useState<PremiersJoursDraftItem[]>(initialItems);
  const [editing, setEditing] = useState(false);
  const [selectedMeasureId, setSelectedMeasureId] = useState(allMeasures[0]?.id ?? "");
  const [selectedPhase, setSelectedPhase] = useState<PremiersJoursPhase>("jour-1");
  const [selectedVehicule, setSelectedVehicule] = useState("Décret");
  const [saving, startSave] = useTransition();
  const [savedMsg, setSavedMsg] = useState(false);

  const inputsById = useMemo(
    () => new Map(costingInputs.map((m) => [m.measureId, m])),
    [costingInputs],
  );
  const measuresById = useMemo(
    () => new Map(allMeasures.map((m) => [m.id, m])),
    [allMeasures],
  );

  // Calcul live v2 UNIQUEMENT sur les mesures référencées dans la séquence (fin du cumul codé en dur)
  const linkedInputs = useMemo(() => {
    const seen = new Set<string>();
    const out: MeasureCostingInputV2[] = [];
    for (const it of items) {
      if (it.measureId && !seen.has(it.measureId)) {
        const found = inputsById.get(it.measureId);
        if (found) {
          seen.add(it.measureId);
          out.push(found);
        }
      }
    }
    return out;
  }, [items, inputsById]);

  const budgetSeq = useMemo(() => computeBudgetV2(linkedInputs), [linkedInputs]);
  const empreinteSeq = useMemo(() => computeEmpreinteV2(linkedInputs), [linkedInputs]);

  function addItem() {
    const m = measuresById.get(selectedMeasureId);
    if (!m) return;
    if (items.some((x) => x.measureId === m.id)) return;
    setItems((prev) => [
      ...prev,
      {
        measureId: m.id,
        label: m.title,
        blocLabel: m.blocTitle,
        isKey: m.isKey,
        phase: selectedPhase,
        vehicule: selectedVehicule,
      },
    ]);
    setSavedMsg(false);
  }

  function removeItem(idx: number) {
    setItems((prev) => prev.filter((_, i) => i !== idx));
    setSavedMsg(false);
  }

  function movePhase(idx: number, phase: PremiersJoursPhase) {
    setItems((prev) => prev.map((it, i) => (i === idx ? { ...it, phase } : it)));
    setSavedMsg(false);
  }

  function saveAll() {
    const valid = items
      .filter((it): it is PremiersJoursDraftItem & { measureId: string } => !!it.measureId)
      .map((it) => ({
        measureId: it.measureId,
        phase: it.phase,
        vehicule: it.vehicule,
      }));
    startSave(async () => {
      await savePremiersJoursAction({ programId, slug, items: valid });
      setSavedMsg(true);
      setEditing(false);
      router.refresh();
    });
  }

  const availableMeasures = allMeasures.filter(
    (m) => !items.some((it) => it.measureId === m.id),
  );

  return (
    <div className="space-y-6">
      {canEdit && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-card border border-trait bg-creme-100 px-4 py-3 text-xs">
          <span className="text-encre-soft">
            Vue dérivée par référence : chaque carte pointe vers une mesure réelle du programme.
          </span>
          <div className="flex items-center gap-2">
            {savedMsg && <span className="text-verifie">✓ Séquence enregistrée</span>}
            {!editing ? (
              <button
                type="button"
                onClick={() => setEditing(true)}
                className="btn px-3 py-1.5 text-xs"
              >
                ✎ Composer la séquence
              </button>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => {
                    setItems(initialItems);
                    setEditing(false);
                  }}
                  className="btn px-3 py-1.5 text-xs"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  disabled={saving}
                  onClick={saveAll}
                  className="btn btn-primary px-3 py-1.5 text-xs"
                >
                  {saving ? "Enregistrement…" : "Enregistrer la séquence"}
                </button>
              </>
            )}
          </div>
        </div>
      )}

      {/* Formulaire d'ajout de mesure */}
      {canEdit && editing && (
        <div className="card p-4 space-y-3">
          <div className="label">Ajouter une mesure du programme à la séquence</div>
          {availableMeasures.length === 0 ? (
            <p className="text-xs text-encre-muted">
              Toutes les mesures du programme sont déjà placées dans la séquence.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[1fr_140px_150px_auto]">
              <select
                className="field text-xs"
                value={selectedMeasureId}
                onChange={(e) => setSelectedMeasureId(e.target.value)}
              >
                {availableMeasures.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.isKey ? "★ " : ""}
                    {m.title} ({m.blocTitle})
                  </option>
                ))}
              </select>
              <select
                className="field text-xs"
                value={selectedPhase}
                onChange={(e) => setSelectedPhase(e.target.value as PremiersJoursPhase)}
              >
                {PHASES.map((p) => (
                  <option key={p.key} value={p.key}>
                    {p.titre}
                  </option>
                ))}
              </select>
              <select
                className="field text-xs"
                value={selectedVehicule}
                onChange={(e) => setSelectedVehicule(e.target.value)}
              >
                {VEHICULES.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <button type="button" onClick={addItem} className="btn btn-primary px-3 py-1.5 text-xs">
                + Ajouter
              </button>
            </div>
          )}
        </div>
      )}

      {/* Colonnes Jour 1 / Semaine 1 / 100 jours */}
      {items.length === 0 ? (
        <div className="card p-6 text-sm text-encre-soft">
          <p className="font-medium">Aucune séquence de démarrage composée.</p>
          <p className="mt-1 text-encre-muted">
            Cette page ordonne les mesures existantes en « Jour 1 / Semaine 1 / 100 jours » et
            calcule automatiquement le double chiffrage v2 engagé.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          {PHASES.map((phase) => {
            const phaseItems = items
              .map((it, idx) => ({ it, idx }))
              .filter(({ it }) => it.phase === phase.key);

            return (
              <div key={phase.key}>
                <div className="flex items-baseline gap-2">
                  <h2 className="text-lg font-semibold">{phase.titre}</h2>
                  <span className="text-xs text-encre-muted">{phase.sous}</span>
                </div>
                <div className="mt-3 space-y-3">
                  {phaseItems.length === 0 ? (
                    <div className="rounded-card border border-dashed border-trait p-4 text-xs text-encre-ghost">
                      Aucune mesure dans cette phase.
                    </div>
                  ) : (
                    phaseItems.map(({ it, idx }) => (
                      <div key={`${it.measureId ?? it.label}-${idx}`} className="card p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="flex items-center gap-1.5 font-medium leading-snug">
                            {it.isKey && <span className="text-or">★</span>}
                            {it.measureId ? (
                              <Link
                                href={`/programme/${slug}/mesure/${it.measureId}`}
                                className="hover:underline"
                              >
                                {it.label}
                              </Link>
                            ) : (
                              <span>{it.label}</span>
                            )}
                          </div>
                          {canEdit && editing && (
                            <button
                              type="button"
                              onClick={() => removeItem(idx)}
                              className="text-xs text-conteste hover:underline"
                              title="Retirer de la séquence"
                            >
                              ✕
                            </button>
                          )}
                        </div>
                        <div className="mt-2 flex flex-wrap gap-1.5 text-xs">
                          <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-encre-muted">
                            {it.vehicule}
                          </span>
                          {it.blocLabel && (
                            <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-encre-muted">
                              {it.blocLabel}
                            </span>
                          )}
                        </div>
                        {canEdit && editing && (
                          <div className="mt-2.5 flex items-center gap-1 border-t border-trait/60 pt-2 text-[11px]">
                            <span className="text-encre-ghost">Phase :</span>
                            {PHASES.map((p) => (
                              <button
                                key={p.key}
                                type="button"
                                onClick={() => movePhase(idx, p.key)}
                                className={`rounded border px-1.5 py-0.5 ${
                                  it.phase === p.key
                                    ? "border-encre bg-encre text-creme-50"
                                    : "border-trait text-encre-muted"
                                }`}
                              >
                                {p.titre}
                              </button>
                            ))}
                          </div>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Double chiffrage v2 calculé dynamiquement sur les mesures référencées */}
      {linkedInputs.length > 0 && (
        <div className="rounded-card border border-trait bg-creme-100 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="label">
              Double chiffrage v2 engagé sur la séquence ({linkedInputs.length} mesure
              {linkedInputs.length > 1 ? "s" : ""} référencée{linkedInputs.length > 1 ? "s" : ""})
            </div>
            <span className="text-xs text-encre-muted">
              {budgetSeq.coverage.estimatedCount} chiffrée
              {budgetSeq.coverage.estimatedCount > 1 ? "s" : ""} ·{" "}
              {budgetSeq.coverage.nonBudgetaryCount} régl. ·{" "}
              {budgetSeq.coverage.unestimatedCount} non chiffrée
              {budgetSeq.coverage.unestimatedCount > 1 ? "s" : ""}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-lg border border-trait bg-surface p-3">
              <div className="label text-[10px]">Solde net mesures (/an)</div>
              <div className="mt-1 font-mono text-lg font-semibold">
                {budgetSeq.coverage.estimatedCount > 0
                  ? formatSignedEur(budgetSeq.measuresNetBalance.annualizedAvgEur)
                  : "Non chiffré"}
              </div>
              <div className="text-[11px] text-encre-ghost">
                Dép. − {formatEur(budgetSeq.depenses.annualizedAvgEur)} · Rec. +{" "}
                {formatEur(budgetSeq.recettes.annualizedAvgEur)}
              </div>
            </div>

            <div className="rounded-lg border border-trait bg-surface p-3">
              <div className="label text-[10px]">CO₂eq (physique)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-capital-co2">
                {empreinteSeq.physical.co2.netTotal !== null
                  ? formatCo2Tonnes(empreinteSeq.physical.co2.netTotal)
                  : "Non quantifié"}
              </div>
            </div>

            <div className="rounded-lg border border-trait bg-surface p-3">
              <div className="label text-[10px]">Sols (mandat)</div>
              <div className="mt-1 font-mono text-lg font-semibold text-capital-sols">
                {empreinteSeq.physical.sols.netTotal !== null
                  ? formatSolsHa(empreinteSeq.physical.sols.netTotal)
                  : "Non quantifié"}
              </div>
            </div>

            <div className="rounded-lg border border-trait bg-surface p-3">
              <div className="label text-[10px]">Eau douce</div>
              <div className="mt-1 font-mono text-lg font-semibold text-capital-eau">
                {empreinteSeq.physical.eau.netTotal !== null
                  ? formatEauMm3(empreinteSeq.physical.eau.netTotal)
                  : "Non quantifié"}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap gap-2 text-xs">
            {BUDGET_VERT_AXES.map((axId) => {
              const ax = empreinteSeq.axes[axId];
              if (ax.touchedMeasureCount === 0) return null;
              return (
                <span
                  key={axId}
                  className="rounded-full border border-trait bg-surface px-2.5 py-1 text-[11px]"
                >
                  <b>{ax.shortLabel}</b> : +{ax.buckets.favorable.measureCount} fav · ±
                  {ax.buckets.mixte.measureCount} mix · −{ax.buckets.defavorable.measureCount} déf
                </span>
              );
            })}
          </div>
          <p className="text-xs text-encre-muted">
            Calculé en direct depuis les mesures référencées — jamais de score unique ni de
            compensation entre axes.
          </p>
        </div>
      )}
    </div>
  );
}
