"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import ecologieMethodoV2 from "../../methodologie/v2/ecologie.json";
import type {
  CitizenBudget,
  CitizenBudgetRole,
  CitizenMeasureOverride,
  MacroBudget,
} from "@/types";
import type { MeasureContext } from "@/lib/derived";
import {
  saveOverridesAction,
  saveCitizenMacroAction,
  deleteCitizenBudgetAction,
  addMemberAction,
  removeMemberAction,
} from "@/app/(public)/programme/[slug]/simuler/actions";
import {
  BUDGET_DISPLAY_UNITS,
  BUDGET_HORIZONS,
  BUDGET_KINDS,
  BUDGET_VERT_AXES,
  BUDGET_VERT_STATES,
  applyCitizenOverlayV2,
  computeSimulationDiffV2,
  formatCo2Tonnes,
  formatEauMm3,
  formatEur,
  formatSignedEur,
  formatSolsHa,
  fromCanonicalEur,
  macroLegacyToV2,
  measureToCostingInputV2,
  normalizeCitizenOverrideV2,
  toCanonicalEur,
  type BudgetDisplayUnit,
  type BudgetHorizon,
  type BudgetKind,
  type BudgetVertAxisId,
  type BudgetVertState,
  type CitizenMeasureOverrideV2,
  type MeasureBudgetV2,
  type MeasureCostingInputV2,
} from "@/lib/chiffrage/v2";

const PERIODES = [1, 2, 3, 5, 10];

const STATE_PILLS: Record<
  BudgetVertState,
  { short: string; label: string; activeCls: string }
> = {
  favorable: {
    short: "Fav.",
    label: "Favorable",
    activeCls: "bg-capital-biodiv text-white border-capital-biodiv",
  },
  mixte: {
    short: "Mixte",
    label: "Mixte",
    activeCls: "bg-or text-white border-or",
  },
  neutre: {
    short: "Neutre",
    label: "Neutre",
    activeCls: "bg-creme-300 text-encre border-encre-muted",
  },
  defavorable: {
    short: "Défav.",
    label: "Défavorable",
    activeCls: "bg-conteste text-white border-conteste",
  },
  non_evalue: {
    short: "Non év.",
    label: "Non évalué",
    activeCls: "bg-encre-muted text-white border-encre-muted",
  },
};

const AXIS_SHORT = new Map(
  ecologieMethodoV2.axes.map((a) => [a.id as BudgetVertAxisId, a.shortLabel]),
);

function formatOfficialBudget(b: MeasureBudgetV2): string {
  if (b.status === "non_chiffre") return "Non chiffré";
  if (b.status === "sans_impact_budgetaire") return "Réglementaire (0 €)";
  const sign = b.kind === "depense" ? "− " : b.kind === "recette" ? "+ " : "⇄ ";
  const hor =
    b.horizon === "annuel"
      ? "/an"
      : b.horizon === "mandat"
        ? "/mandat"
        : ` (A${b.yearOffset ?? 1})`;
  return `${sign}${formatEur(b.amountEur, b.displayUnit)}${hor}`;
}

export function CitizenBudgetEditor({
  budget,
  program,
  measures,
  programMacro,
  myRole,
  members,
  allUsers,
}: {
  budget: CitizenBudget;
  program: { id: string; title: string; slug: string };
  measures: MeasureContext[];
  programMacro: MacroBudget;
  myRole: CitizenBudgetRole | null;
  members: { userId: string; role: CitizenBudgetRole }[];
  allUsers: { id: string; name: string; email: string }[];
}) {
  const router = useRouter();
  const canEdit = myRole === "proprietaire" || myRole === "contributeur";

  const [macro, setMacro] = useState<MacroBudget>(budget.macro ?? programMacro);

  // Normaliser tous les overrides initiaux en v2 (sans ecoRating)
  const [overridesV2, setOverridesV2] = useState<Record<string, CitizenMeasureOverrideV2>>(() => {
    const out: Record<string, CitizenMeasureOverrideV2> = {};
    const fallbackUnit = (budget.macro ?? programMacro).unite;
    for (const [mId, raw] of Object.entries(budget.overrides)) {
      const norm = normalizeCitizenOverrideV2(raw, fallbackUnit);
      if (norm) out[mId] = norm;
    }
    return out;
  });

  const [dirty, setDirty] = useState(false);
  const [saving, startSave] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [saved, setSaved] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [editMacro, setEditMacro] = useState(false);
  const [savingMacro, startSaveMacro] = useTransition();

  const [memberEmail, setMemberEmail] = useState("");
  const [memberError, setMemberError] = useState("");
  const [addingMember, startAddMember] = useTransition();

  const officialInputs: MeasureCostingInputV2[] = useMemo(
    () =>
      measures.map((mc) =>
        measureToCostingInputV2(mc.measure, mc.bloc.id, mc.bloc.title),
      ),
    [measures],
  );

  const officialById = useMemo(
    () => new Map(officialInputs.map((m) => [m.measureId, m])),
    [officialInputs],
  );

  function updateMeasureOverride(
    measureId: string,
    updater: (prev: CitizenMeasureOverrideV2) => CitizenMeasureOverrideV2,
  ) {
    setOverridesV2((prev) => {
      const next = updater(prev[measureId] ?? {});
      const hasBudget = next.budget !== undefined;
      const hasAxes = next.axes && Object.keys(next.axes).length > 0;
      const hasPhys =
        next.physical &&
        (next.physical.co2TonnesPerYear !== undefined ||
          next.physical.solsHectares !== undefined ||
          next.physical.eauMillionM3PerYear !== undefined);
      const hasRationale = !!next.rationale?.trim();

      if (!hasBudget && !hasAxes && !hasPhys && !hasRationale) {
        const copy = { ...prev };
        delete copy[measureId];
        return copy;
      }
      return { ...prev, [measureId]: next };
    });
    setDirty(true);
    setSaved(false);
    setSaveError(null);
  }

  function saveAll() {
    startSave(async () => {
      const payload: Record<string, CitizenMeasureOverride> = {};
      for (const [mId, ov2] of Object.entries(overridesV2)) {
        payload[mId] = {
          v2: ov2,
          co2Value: ov2.physical?.co2TonnesPerYear,
          solsValue: ov2.physical?.solsHectares,
          eauValue: ov2.physical?.eauMillionM3PerYear,
        };
      }
      const res = await saveOverridesAction({
        budgetId: budget.id,
        programSlug: program.slug,
        overrides: payload,
      });
      if (res.ok) {
        setSaved(true);
        setDirty(false);
        setSaveError(null);
      } else {
        setSaveError(res.error);
      }
    });
  }

  function saveMacro() {
    startSaveMacro(async () => {
      await saveCitizenMacroAction({ budgetId: budget.id, programSlug: program.slug, macro });
      setEditMacro(false);
    });
  }

  function deleteSimulation() {
    if (!confirm("Supprimer cette simulation définitivement ?")) return;
    startDelete(async () => {
      await deleteCitizenBudgetAction({ budgetId: budget.id, programSlug: program.slug });
      router.push(`/programme/${program.slug}/simuler`);
    });
  }

  // Calcul live v2 (zéro ecoScore)
  const overlay = useMemo(
    () => ({
      macro: macroLegacyToV2(macro),
      overrides: overridesV2,
    }),
    [macro, overridesV2],
  );

  const applied = useMemo(
    () => applyCitizenOverlayV2(officialInputs, overlay),
    [officialInputs, overlay],
  );

  const diff = useMemo(
    () => computeSimulationDiffV2(officialInputs, overlay, macroLegacyToV2(programMacro)),
    [officialInputs, overlay, programMacro],
  );

  // Grouper les mesures par bloc
  const byBloc = useMemo(() => {
    const map = new Map<string, { title: string; measures: MeasureContext[] }>();
    for (const mc of measures) {
      const existing = map.get(mc.bloc.id);
      if (existing) existing.measures.push(mc);
      else map.set(mc.bloc.id, { title: mc.bloc.title, measures: [mc] });
    }
    return Array.from(map.values());
  }, [measures]);

  const memberUsers = members.map((m) => ({
    ...m,
    user: allUsers.find((u) => u.id === m.userId),
  }));

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{budget.title}</h1>
          {budget.description && (
            <p className="mt-1 text-sm text-encre-muted">{budget.description}</p>
          )}
          <div className="mt-1 text-xs text-encre-ghost">
            Simulation citoyenne v2 · {program.title} ·{" "}
            {myRole
              ? `Vous êtes ${myRole === "proprietaire" ? "propriétaire" : "contributeur"}`
              : "Lecture seule"}
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {saveError && <span className="text-xs text-conteste">{saveError}</span>}
          {canEdit && dirty && (
            <button
              onClick={saveAll}
              disabled={saving}
              className="btn btn-primary px-4 py-2 text-sm"
            >
              {saving ? "Sauvegarde…" : "Enregistrer mes évaluations"}
            </button>
          )}
          {saved && !dirty && (
            <span className="self-center text-sm text-verifie">✓ Enregistré</span>
          )}
          {myRole === "proprietaire" && (
            <button
              onClick={deleteSimulation}
              disabled={deleting}
              className="btn border-conteste-border bg-conteste-bg px-3 py-2 text-sm text-conteste"
            >
              {deleting ? "Suppression…" : "Supprimer"}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_330px]">
        {/* Liste des mesures */}
        <div className="space-y-8">
          {byBloc.map(({ title: blocTitle, measures: blocMeasures }) => (
            <section key={blocTitle}>
              <div className="label mb-3 border-b border-trait pb-2">{blocTitle}</div>
              <div className="space-y-3">
                {blocMeasures.map((mc) => {
                  const id = mc.measure.id;
                  const official = officialById.get(id)!;
                  const ov = overridesV2[id] ?? {};
                  return (
                    <MeasureRowV2
                      key={id}
                      mc={mc}
                      official={official}
                      override={ov}
                      canEdit={canEdit}
                      defaultUnit={macro.unite}
                      onUpdate={(updater) => updateMeasureOverride(id, updater)}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {/* Panneau latéral live v2 */}
        <aside className="space-y-4">
          {/* Synthèse Budgétaire */}
          <div className="card p-4">
            <div className="label mb-3">Synthèse budgétaire v2 (/an)</div>
            <div className="space-y-2 text-sm">
              <Row
                label="Mesures réévaluées (€)"
                val={`${applied.overriddenBudgetCount} / ${measures.length}`}
              />
              <Row
                label="Dépenses simulées"
                val={`− ${formatEur(diff.simulatedBudget.depenses.annualizedAvgEur)}`}
              />
              <Row
                label="Recettes simulées"
                val={`+ ${formatEur(diff.simulatedBudget.recettes.annualizedAvgEur)}`}
              />
              <Row
                label="Solde net simulé"
                val={formatSignedEur(diff.simulatedBudget.measuresNetBalance.annualizedAvgEur)}
                accent
              />
              <Row
                label="Δ vs officiel"
                val={formatSignedEur(diff.budgetDelta.soldeAnnualizedEur)}
              />
              <Row
                label="Restant non chiffrées"
                val={`${diff.simulatedBudget.coverage.unestimatedCount}`}
              />
            </div>
          </div>

          {/* Synthèse Budget Vert + Physique (zéro ecoScore) */}
          <div className="card p-4">
            <div className="label mb-3">Budget Vert &amp; Physique (sans score unique)</div>
            <div className="space-y-2 text-sm">
              <Row
                label="Axes requalifiés"
                val={`${diff.reclassifiedMeasures.length}`}
                accent
              />
              <div className="border-t border-trait pt-2" />
              <div className="label text-[10px]">Indicateurs physiques séparés</div>
              <Row
                label="CO₂eq"
                val={
                  diff.simulatedEmpreinte.physical.co2.netTotal !== null
                    ? formatCo2Tonnes(diff.simulatedEmpreinte.physical.co2.netTotal)
                    : "Non quantifié"
                }
              />
              <Row
                label="Sols (mandat)"
                val={
                  diff.simulatedEmpreinte.physical.sols.netTotal !== null
                    ? formatSolsHa(diff.simulatedEmpreinte.physical.sols.netTotal)
                    : "Non quantifié"
                }
              />
              <Row
                label="Eau douce"
                val={
                  diff.simulatedEmpreinte.physical.eau.netTotal !== null
                    ? formatEauMm3(diff.simulatedEmpreinte.physical.eau.netTotal)
                    : "Non quantifié"
                }
              />
            </div>
            <p className="mt-3 text-[11px] text-encre-muted">
              Aucune compensation entre axes ni entre indicateurs physiques.
            </p>
          </div>

          {/* Hypothèses macro de la simulation */}
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <div className="label">Hypothèses macro</div>
              {canEdit && !editMacro && (
                <button className="btn px-2 py-1 text-xs" onClick={() => setEditMacro(true)}>
                  ✎ Modifier
                </button>
              )}
            </div>
            {!editMacro ? (
              <div className="mt-3 space-y-1 text-sm text-encre-soft">
                <div>
                  Solde macro A1 ·{" "}
                  <b className="font-mono">
                    {formatSignedEur(diff.simulatedBudget.macroProjection.soldeAn1Eur, macro.unite)}
                  </b>
                </div>
                <div>
                  Cumulé {macro.periodeAnnees} an{macro.periodeAnnees > 1 ? "s" : ""} ·{" "}
                  <b className="font-mono">
                    {formatSignedEur(
                      diff.simulatedBudget.macroProjection.soldeCumuleEur,
                      macro.unite,
                    )}
                  </b>
                </div>
                <div className="pt-2 text-xs text-encre-ghost">
                  Inflation {(macro.inflation * 100).toFixed(1)} % · Croissance{" "}
                  {(macro.croissance * 100).toFixed(1)} %
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3 text-sm">
                <MacroField label={`Dépenses réf. (${macro.unite}/an)`}>
                  <input
                    type="number"
                    className="field"
                    value={macro.depensesReference}
                    onChange={(e) =>
                      setMacro((m) => ({ ...m, depensesReference: Number(e.target.value) }))
                    }
                  />
                </MacroField>
                <MacroField label={`Recettes réf. (${macro.unite}/an)`}>
                  <input
                    type="number"
                    className="field"
                    value={macro.recettesReference}
                    onChange={(e) =>
                      setMacro((m) => ({ ...m, recettesReference: Number(e.target.value) }))
                    }
                  />
                </MacroField>
                <div className="grid grid-cols-2 gap-2">
                  <MacroField label="Inflation %/an">
                    <input
                      type="number"
                      step="0.1"
                      className="field"
                      value={+(macro.inflation * 100).toFixed(2)}
                      onChange={(e) =>
                        setMacro((m) => ({ ...m, inflation: Number(e.target.value) / 100 }))
                      }
                    />
                  </MacroField>
                  <MacroField label="Croissance %/an">
                    <input
                      type="number"
                      step="0.1"
                      className="field"
                      value={+(macro.croissance * 100).toFixed(2)}
                      onChange={(e) =>
                        setMacro((m) => ({ ...m, croissance: Number(e.target.value) / 100 }))
                      }
                    />
                  </MacroField>
                  <MacroField label="Période">
                    <select
                      className="field"
                      value={macro.periodeAnnees}
                      onChange={(e) =>
                        setMacro((m) => ({ ...m, periodeAnnees: Number(e.target.value) }))
                      }
                    >
                      {PERIODES.map((p) => (
                        <option key={p} value={p}>
                          {p} an{p > 1 ? "s" : ""}
                        </option>
                      ))}
                    </select>
                  </MacroField>
                  <MacroField label="Unité">
                    <select
                      className="field"
                      value={macro.unite}
                      onChange={(e) =>
                        setMacro((m) => ({ ...m, unite: e.target.value as MacroBudget["unite"] }))
                      }
                    >
                      {BUDGET_DISPLAY_UNITS.map((u) => (
                        <option key={u} value={u}>
                          {u}
                        </option>
                      ))}
                    </select>
                  </MacroField>
                </div>
                <div className="flex justify-end gap-2">
                  <button
                    className="btn px-3 py-1.5 text-xs"
                    onClick={() => {
                      setMacro(budget.macro ?? programMacro);
                      setEditMacro(false);
                    }}
                  >
                    Annuler
                  </button>
                  <button
                    className="btn btn-primary px-3 py-1.5 text-xs"
                    onClick={saveMacro}
                    disabled={savingMacro}
                  >
                    {savingMacro ? "…" : "Enregistrer"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Membres (propriétaire uniquement) */}
          {myRole === "proprietaire" && (
            <div className="card p-4">
              <div className="label mb-3">Membres</div>
              <div className="space-y-2">
                {memberUsers.map((m) => (
                  <div
                    key={m.userId}
                    className="flex items-center justify-between gap-2 text-sm"
                  >
                    <span>
                      {m.user?.name ?? m.userId}{" "}
                      <span className="text-xs text-encre-ghost">({m.role})</span>
                    </span>
                    {m.role !== "proprietaire" && (
                      <button
                        className="text-xs text-conteste hover:underline"
                        onClick={() => {
                          startAddMember(async () => {
                            await removeMemberAction({
                              budgetId: budget.id,
                              programSlug: program.slug,
                              memberId: m.userId,
                            });
                          });
                        }}
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-3 border-t border-trait pt-3">
                <div className="label mb-1 text-xs">Ajouter un contributeur</div>
                <div className="flex gap-2">
                  <input
                    type="email"
                    placeholder="e-mail du compte"
                    className="field flex-1 text-xs"
                    value={memberEmail}
                    onChange={(e) => {
                      setMemberEmail(e.target.value);
                      setMemberError("");
                    }}
                  />
                  <button
                    className="btn px-2 py-1 text-xs"
                    disabled={addingMember || !memberEmail}
                    onClick={() => {
                      startAddMember(async () => {
                        const res = await addMemberAction({
                          budgetId: budget.id,
                          programSlug: program.slug,
                          userEmail: memberEmail,
                        });
                        if (res.ok) setMemberEmail("");
                        else setMemberError(res.error);
                      });
                    }}
                  >
                    +
                  </button>
                </div>
                {memberError && <p className="mt-1 text-xs text-conteste">{memberError}</p>}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function MeasureRowV2({
  mc,
  official,
  override,
  canEdit,
  defaultUnit,
  onUpdate,
}: {
  mc: MeasureContext;
  official: MeasureCostingInputV2;
  override: CitizenMeasureOverrideV2;
  canEdit: boolean;
  defaultUnit: BudgetDisplayUnit;
  onUpdate: (updater: (prev: CitizenMeasureOverrideV2) => CitizenMeasureOverrideV2) => void;
}) {
  const { measure, isKey } = mc;
  const [showEcoAxes, setShowEcoAxes] = useState(
    () => !!(override.axes && Object.keys(override.axes).length > 0),
  );
  const [showPhysical, setShowPhysical] = useState(
    () =>
      override.physical?.co2TonnesPerYear !== undefined ||
      override.physical?.solsHectares !== undefined ||
      override.physical?.eauMillionM3PerYear !== undefined,
  );

  const budgetMode: "inherit" | MeasureBudgetV2["status"] = override.budget
    ? override.budget.status
    : "inherit";

  const overriddenAxesCount = Object.keys(override.axes ?? {}).length;

  function setBudgetMode(nextMode: "inherit" | MeasureBudgetV2["status"]) {
    onUpdate((prev) => {
      if (nextMode === "inherit") {
        const { budget: _removed, ...rest } = prev;
        void _removed;
        return rest;
      }
      if (nextMode === "non_chiffre" || nextMode === "sans_impact_budgetaire") {
        return { ...prev, budget: { status: nextMode } };
      }
      // "chiffre" — on ne recopie pas minEur/maxEur officiels car la simulation
      // citoyenne saisit une estimation ponctuelle (sinon Zod rejette hors fourchette).
      const base =
        official.budget.status === "chiffre"
          ? {
              status: "chiffre" as const,
              kind: official.budget.kind,
              amountEur: official.budget.amountEur,
              displayUnit: official.budget.displayUnit,
              horizon: official.budget.horizon,
              ...(official.budget.horizon === "ponctuel" && official.budget.yearOffset
                ? { yearOffset: official.budget.yearOffset }
                : {}),
            }
          : {
              status: "chiffre" as const,
              kind: "depense" as BudgetKind,
              amountEur: 0,
              displayUnit: defaultUnit,
              horizon: "annuel" as BudgetHorizon,
            };
      return { ...prev, budget: { ...base } };
    });
  }

  function patchChiffreBudget(
    patch: Partial<Extract<MeasureBudgetV2, { status: "chiffre" }>>,
  ) {
    onUpdate((prev) => {
      if (!prev.budget || prev.budget.status !== "chiffre") return prev;
      const { minEur: _min, maxEur: _max, ...clean } = prev.budget;
      void _min;
      void _max;
      return { ...prev, budget: { ...clean, ...patch } };
    });
  }

  function toggleAxisOverride(axisId: BudgetVertAxisId, nextState: BudgetVertState) {
    const officialState = official.ecologie.axes[axisId]?.state ?? "neutre";
    onUpdate((prev) => {
      const nextAxes = { ...(prev.axes ?? {}) };
      if (nextState === officialState) {
        delete nextAxes[axisId];
      } else {
        nextAxes[axisId] = { state: nextState };
      }
      return {
        ...prev,
        axes: Object.keys(nextAxes).length > 0 ? nextAxes : undefined,
      };
    });
  }

  function patchPhysical(
    field: "co2TonnesPerYear" | "solsHectares" | "eauMillionM3PerYear",
    raw: string,
  ) {
    const val = raw === "" ? undefined : Number(raw);
    onUpdate((prev) => {
      const nextPhys = { ...(prev.physical ?? {}) };
      if (val === undefined || !Number.isFinite(val)) {
        delete nextPhys[field];
      } else {
        nextPhys[field] = val;
      }
      return {
        ...prev,
        physical: Object.keys(nextPhys).length > 0 ? nextPhys : undefined,
      };
    });
  }

  return (
    <div
      className={`rounded-card border p-4 ${
        isKey ? "border-or-border bg-or-bg/25" : "border-trait bg-surface"
      }`}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div className="flex items-center gap-1.5">
          {isKey && <span className="text-sm text-or">★</span>}
          <span className="text-sm font-medium leading-snug">{measure.title}</span>
        </div>
        <span className="font-mono text-xs text-encre-ghost">
          Officiel : {formatOfficialBudget(official.budget)}
        </span>
      </div>

      {/* Surcharge budgétaire v2 */}
      <div className="mt-3 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="label text-[10px]">Budget :</span>
          {(
            [
              ["inherit", "Hériter officiel"],
              ["chiffre", "Réévaluer (€)"],
              ["sans_impact_budgetaire", "Réglementaire (0 €)"],
              ["non_chiffre", "Non chiffré"],
            ] as const
          ).map(([mode, label]) => (
            <button
              key={mode}
              type="button"
              disabled={!canEdit}
              onClick={() => setBudgetMode(mode)}
              className={`rounded border px-2 py-0.5 text-[11px] transition-colors ${
                budgetMode === mode
                  ? "border-encre bg-encre text-creme-50"
                  : "border-trait bg-creme-100 text-encre-muted hover:border-encre-muted"
              } ${!canEdit ? "cursor-default opacity-80" : ""}`}
            >
              {label}
            </button>
          ))}
        </div>

        {override.budget?.status === "chiffre" && (
          <div className="grid grid-cols-2 gap-2 rounded-lg border border-trait/70 bg-creme-100/50 p-2.5 sm:grid-cols-4">
            <div>
              <div className="label mb-0.5 text-[9px]">Nature</div>
              <select
                className="field w-full text-xs"
                disabled={!canEdit}
                value={override.budget.kind}
                onChange={(e) => patchChiffreBudget({ kind: e.target.value as BudgetKind })}
              >
                {BUDGET_KINDS.map((k) => (
                  <option key={k} value={k}>
                    {k === "depense"
                      ? "Dépense (−)"
                      : k === "recette"
                        ? "Recette (+)"
                        : "Redéploiement (⇄)"}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="label mb-0.5 text-[9px]">Montant</div>
              <input
                type="number"
                min={0}
                step="any"
                disabled={!canEdit}
                className="field w-full text-xs"
                value={fromCanonicalEur(
                  override.budget.amountEur,
                  override.budget.displayUnit,
                )}
                onChange={(e) => {
                  const n = Number(e.target.value);
                  if (!Number.isFinite(n) || n < 0) return;
                  try {
                    patchChiffreBudget({
                      amountEur: toCanonicalEur(n, override.budget!.status === "chiffre" ? override.budget!.displayUnit : defaultUnit),
                    });
                  } catch {
                    // ignore hors bornes
                  }
                }}
              />
            </div>
            <div>
              <div className="label mb-0.5 text-[9px]">Unité</div>
              <select
                className="field w-full text-xs"
                disabled={!canEdit}
                value={override.budget.displayUnit}
                onChange={(e) => {
                  const nextUnit = e.target.value as BudgetDisplayUnit;
                  const currentDisplay = fromCanonicalEur(
                    override.budget!.status === "chiffre" ? override.budget!.amountEur : 0,
                    override.budget!.status === "chiffre" ? override.budget!.displayUnit : defaultUnit,
                  );
                  try {
                    patchChiffreBudget({
                      displayUnit: nextUnit,
                      amountEur: toCanonicalEur(currentDisplay, nextUnit),
                    });
                  } catch {
                    patchChiffreBudget({ displayUnit: nextUnit });
                  }
                }}
              >
                {BUDGET_DISPLAY_UNITS.map((u) => (
                  <option key={u} value={u}>
                    {u}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <div className="label mb-0.5 text-[9px]">Horizon</div>
              <select
                className="field w-full text-xs"
                disabled={!canEdit}
                value={override.budget.horizon}
                onChange={(e) =>
                  patchChiffreBudget({ horizon: e.target.value as BudgetHorizon })
                }
              >
                {BUDGET_HORIZONS.map((h) => (
                  <option key={h} value={h}>
                    {h === "annuel" ? "Annuel (/an)" : h === "mandat" ? "Mandat (5 ans)" : "Ponctuel"}
                  </option>
                ))}
              </select>
            </div>
          </div>
        )}
      </div>

      {/* Toggle Budget Vert 6 axes + Physique */}
      <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-trait/60 pt-2.5 text-xs">
        <button
          type="button"
          onClick={() => setShowEcoAxes((v) => !v)}
          className="font-medium text-encre-soft underline hover:text-encre"
        >
          {showEcoAxes ? "▾ Masquer Budget Vert (6 axes)" : "▸ Requalifier Budget Vert (6 axes)"}
          {overriddenAxesCount > 0 && ` · ${overriddenAxesCount} modifié${overriddenAxesCount > 1 ? "s" : ""}`}
        </button>
        <button
          type="button"
          onClick={() => setShowPhysical((v) => !v)}
          className="text-encre-muted underline hover:text-encre"
        >
          {showPhysical ? "▾ Masquer physique (CO₂ / Sols / Eau)" : "▸ Physique (CO₂ / Sols / Eau)"}
        </button>
      </div>

      {/* Grille Budget Vert 6 axes */}
      {showEcoAxes && (
        <div className="mt-3 space-y-2 rounded-lg border border-trait/70 bg-creme-100/40 p-3">
          {BUDGET_VERT_AXES.map((axisId) => {
            const officialState = official.ecologie.axes[axisId]?.state ?? "neutre";
            const currentState = override.axes?.[axisId]?.state ?? officialState;
            const isOverridden = override.axes?.[axisId] !== undefined;
            return (
              <div
                key={axisId}
                className="flex flex-wrap items-center justify-between gap-2 text-xs"
              >
                <div className="flex items-center gap-1.5">
                  <span className="font-medium text-encre">
                    {AXIS_SHORT.get(axisId) ?? axisId}
                  </span>
                  {isOverridden && (
                    <span className="rounded bg-or-bg px-1 text-[10px] text-or">
                      off. {STATE_PILLS[officialState].short}
                    </span>
                  )}
                </div>
                <div className="flex flex-wrap gap-1">
                  {BUDGET_VERT_STATES.map((st) => {
                    const active = currentState === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        disabled={!canEdit}
                        onClick={() => toggleAxisOverride(axisId, st)}
                        className={`rounded border px-2 py-0.5 text-[11px] transition-colors ${
                          active
                            ? STATE_PILLS[st].activeCls
                            : "border-trait bg-surface text-encre-muted hover:border-encre-muted"
                        } ${!canEdit ? "cursor-default opacity-80" : ""}`}
                      >
                        {STATE_PILLS[st].short}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Physique optionnel Étage 2 */}
      {showPhysical && (
        <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-3">
          <PhysField
            label="CO₂ (t CO₂eq/an)"
            official={
              official.ecologie.physical?.co2TonnesPerYear !== undefined
                ? formatCo2Tonnes(official.ecologie.physical.co2TonnesPerYear)
                : "Non quantifié"
            }
            value={override.physical?.co2TonnesPerYear}
            color="text-capital-co2"
            canEdit={canEdit}
            onChange={(raw) => patchPhysical("co2TonnesPerYear", raw)}
          />
          <PhysField
            label="Sols (ha mandat)"
            official={
              official.ecologie.physical?.solsHectares !== undefined
                ? formatSolsHa(official.ecologie.physical.solsHectares)
                : "Non quantifié"
            }
            value={override.physical?.solsHectares}
            color="text-capital-sols"
            canEdit={canEdit}
            onChange={(raw) => patchPhysical("solsHectares", raw)}
          />
          <PhysField
            label="Eau (Mm³/an)"
            official={
              official.ecologie.physical?.eauMillionM3PerYear !== undefined
                ? formatEauMm3(official.ecologie.physical.eauMillionM3PerYear)
                : "Non quantifié"
            }
            value={override.physical?.eauMillionM3PerYear}
            color="text-capital-eau"
            canEdit={canEdit}
            onChange={(raw) => patchPhysical("eauMillionM3PerYear", raw)}
          />
        </div>
      )}
    </div>
  );
}

function PhysField({
  label,
  official,
  value,
  color,
  canEdit,
  onChange,
}: {
  label: string;
  official: string;
  value: number | undefined;
  color: string;
  canEdit: boolean;
  onChange: (raw: string) => void;
}) {
  return (
    <div>
      <div className={`label mb-0.5 text-[9px] ${color}`}>{label}</div>
      <div className="truncate text-[10px] text-encre-ghost" title={`Officiel : ${official}`}>
        ≡ {official}
      </div>
      {canEdit ? (
        <input
          type="number"
          step="any"
          className="field mt-1 w-full text-xs"
          placeholder="Ma valeur"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value)}
        />
      ) : (
        value !== undefined && (
          <div className={`mt-1 font-mono text-xs font-medium tabular-nums ${color}`}>
            {value}
          </div>
        )
      )}
    </div>
  );
}

function Row({ label, val, accent }: { label: string; val: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-encre-muted">{label}</span>
      <span
        className={`font-mono text-sm font-medium ${accent ? "text-encre" : "text-encre-soft"}`}
      >
        {val}
      </span>
    </div>
  );
}

function MacroField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-0.5 text-xs">{label}</div>
      {children}
    </div>
  );
}
