"use client";

import { useState, useTransition } from "react";
import ecologieMethodoV2 from "../../../methodologie/v2/ecologie.json";
import type {
  IndicativeCosting,
  Measure,
  MeasureStatus,
  SmartObjective,
  Source,
} from "@/types";
import type { MeasurePatch } from "@/lib/db/tree-ops";
import { MEASURE_STATUS_LABELS, MEASURE_STATUS_ORDER } from "@/lib/permissions";
import {
  BUDGET_DISPLAY_UNITS,
  BUDGET_HORIZONS,
  BUDGET_KINDS,
  BUDGET_VERT_STATES,
  MACRO_CHANNELS,
  PUBLIC_SPHERES,
  RAMP_UP_PROFILES,
  formatEur,
  fromCanonicalEur,
  parseLegacyBudgetDisplay,
  parseLegacyEcology,
  toCanonicalEur,
  type BudgetDisplayUnit,
  type BudgetHorizon,
  type BudgetKind,
  type BudgetVertAxisId,
  type BudgetVertState,
  type MacroChannel,
  type MeasureBudgetV2,
  type MeasureEcologyV2,
  type MeasureRelationItem,
  type MeasureRelationType,
  type PublicSphere,
  type RampUpProfile,
  type YearOffset,
} from "@/lib/chiffrage/v2";
import { IndicatifTag, StarCount } from "@/components/ui";
import { SourcesEditor } from "@/components/SourcesEditor";
import {
  addMeasureRelationAction,
  removeMeasureRelationAction,
} from "@/app/(app)/editeur/[programId]/actions";
import { DeleteButton } from "./DeleteButton";

const KIND_LABELS: Record<BudgetKind, string> = {
  depense: "Dépense",
  recette: "Recette",
  redeploiement: "Redéploiement",
};

const HORIZON_LABELS: Record<BudgetHorizon, string> = {
  annuel: "/ an",
  mandat: "/ mandat (5 ans)",
  ponctuel: "Ponctuel",
};

const STATE_UI: Record<
  BudgetVertState,
  { short: string; activeCls: string }
> = {
  favorable: {
    short: "Favorable",
    activeCls: "border-capital-biodiv bg-capital-biodiv/15 text-capital-biodiv font-medium",
  },
  mixte: {
    short: "Mixte",
    activeCls: "border-or-border bg-or-bg text-or font-medium",
  },
  neutre: {
    short: "Neutre",
    activeCls: "border-encre bg-encre text-creme-50 font-medium",
  },
  defavorable: {
    short: "Défavorable",
    activeCls: "border-conteste-border bg-conteste-bg text-conteste font-medium",
  },
  non_evalue: {
    short: "Non évalué",
    activeCls: "border-encre-muted bg-creme-200 text-encre font-medium",
  },
};

const RELATION_LABELS: Record<MeasureRelationType, string> = {
  financee_par: "Financée par",
  depend_de: "Dépend de",
  en_tension_avec: "En tension avec",
};

function budgetV2ToDisplayString(b: MeasureBudgetV2): string {
  if (b.status === "non_chiffre") return "Non chiffré";
  if (b.status === "sans_impact_budgetaire") return "0 € (réglementaire)";
  const prefix =
    b.kind === "recette" ? "+ " : b.kind === "depense" ? "− " : "⇄ ";
  const suffix =
    b.horizon === "annuel"
      ? "/an"
      : b.horizon === "mandat"
        ? " / mandat"
        : ` (An ${b.yearOffset ?? 1})`;
  return `${prefix}${formatEur(b.amountEur, b.displayUnit)}${suffix}`;
}

export function MeasureEditor({
  programId,
  measure,
  allMeasures,
  isKey,
  saving,
  onToggleKey,
  onChange,
  onSave,
  onDelete,
}: {
  programId: string;
  measure: Measure;
  allMeasures: { id: string; title: string; blocTitle: string }[];
  isKey: boolean;
  saving: boolean;
  onToggleKey: () => void;
  onChange: (patch: MeasurePatch) => void;
  onSave: (input: {
    title: string;
    body: string;
    status: MeasureStatus;
    costing: IndicativeCosting;
    budgetV2: MeasureBudgetV2;
    ecologieV2: MeasureEcologyV2;
    smart: SmartObjective | null;
    detach: boolean;
    sources: Source[];
  }) => void;
  onDelete: () => void;
}) {
  const initialBudget =
    measure.budgetV2 ?? parseLegacyBudgetDisplay(measure.costing?.budget?.display);
  const initialEco = measure.ecologieV2 ?? parseLegacyEcology(measure);

  const [budgetV2, setBudgetV2] = useState<MeasureBudgetV2>(initialBudget);
  const [ecoV2, setEcoV2] = useState<MeasureEcologyV2>(initialEco);
  const [showRange, setShowRange] = useState(
    initialBudget.status === "chiffre" &&
      (initialBudget.minEur !== undefined || initialBudget.maxEur !== undefined),
  );
  const [showPhysical, setShowPhysical] = useState(
    Boolean(
      initialEco.physical?.co2TonnesPerYear !== undefined ||
        initialEco.physical?.solsHectares !== undefined ||
        initialEco.physical?.eauMillionM3PerYear !== undefined,
    ),
  );
  const [openGuideAxis, setOpenGuideAxis] = useState<BudgetVertAxisId | null>(null);
  const [smartOn, setSmartOn] = useState(Boolean(measure.smart));

  // Liens entre mesures
  const [relations, setRelations] = useState<MeasureRelationItem[]>(
    measure.relations ?? [],
  );
  const otherMeasures = allMeasures.filter((m) => m.id !== measure.id);
  const [relTargetId, setRelTargetId] = useState(otherMeasures[0]?.id ?? "");
  const [relType, setRelType] = useState<MeasureRelationType>("financee_par");
  const [relNote, setRelNote] = useState("");
  const [relPending, startRelTransition] = useTransition();

  const [saved, setSaved] = useState({
    title: measure.title,
    body: measure.body,
    smart: JSON.stringify(measure.smart ?? null),
  });

  // Champs d'entrée texte contrôlés pour le montant budgétaire (en unité affichée)
  const [amountText, setAmountText] = useState(() =>
    initialBudget.status === "chiffre"
      ? String(fromCanonicalEur(initialBudget.amountEur, initialBudget.displayUnit))
      : "",
  );
  const [minText, setMinText] = useState(() =>
    initialBudget.status === "chiffre" && initialBudget.minEur !== undefined
      ? String(fromCanonicalEur(initialBudget.minEur, initialBudget.displayUnit))
      : "",
  );
  const [maxText, setMaxText] = useState(() =>
    initialBudget.status === "chiffre" && initialBudget.maxEur !== undefined
      ? String(fromCanonicalEur(initialBudget.maxEur, initialBudget.displayUnit))
      : "",
  );

  function parsePositiveFloat(raw: string): number | undefined {
    const cleaned = raw.trim().replace(",", ".");
    if (!cleaned) return undefined;
    const n = Number.parseFloat(cleaned);
    return Number.isFinite(n) && n >= 0 ? n : undefined;
  }

  function updateBudgetChiffre(patch: {
    kind?: BudgetKind;
    displayUnit?: BudgetDisplayUnit;
    horizon?: BudgetHorizon;
    yearOffset?: YearOffset;
    macroChannel?: MacroChannel | "";
    sphere?: PublicSphere | "";
    rampUp?: RampUpProfile | "";
    amountStr?: string;
    minStr?: string;
    maxStr?: string;
  }) {
    const cur =
      budgetV2.status === "chiffre"
        ? budgetV2
        : {
            status: "chiffre" as const,
            kind: "depense" as BudgetKind,
            amountEur: 0,
            displayUnit: "M€" as BudgetDisplayUnit,
            horizon: "annuel" as BudgetHorizon,
          };

    const nextUnit = patch.displayUnit ?? cur.displayUnit;
    const nextAmtStr = patch.amountStr ?? amountText;
    const nextMinStr = patch.minStr ?? minText;
    const nextMaxStr = patch.maxStr ?? maxText;

    if (patch.amountStr !== undefined) setAmountText(patch.amountStr);
    if (patch.minStr !== undefined) setMinText(patch.minStr);
    if (patch.maxStr !== undefined) setMaxText(patch.maxStr);

    const parsedAmt = parsePositiveFloat(nextAmtStr) ?? 0;
    const parsedMin = parsePositiveFloat(nextMinStr);
    const parsedMax = parsePositiveFloat(nextMaxStr);

    const amountEur = toCanonicalEur(parsedAmt, nextUnit);
    const minEur = parsedMin !== undefined ? toCanonicalEur(parsedMin, nextUnit) : undefined;
    const maxEur = parsedMax !== undefined ? toCanonicalEur(parsedMax, nextUnit) : undefined;

    const nextChannel =
      patch.macroChannel !== undefined
        ? patch.macroChannel || undefined
        : "macroChannel" in cur
          ? cur.macroChannel
          : undefined;
    const nextSphere =
      patch.sphere !== undefined
        ? patch.sphere || undefined
        : "sphere" in cur
          ? cur.sphere
          : undefined;
    const nextRampUp =
      patch.rampUp !== undefined
        ? patch.rampUp || undefined
        : "rampUp" in cur
          ? cur.rampUp
          : undefined;

    const next: MeasureBudgetV2 = {
      status: "chiffre",
      kind: patch.kind ?? cur.kind,
      amountEur,
      ...(minEur !== undefined && minEur <= amountEur ? { minEur } : {}),
      ...(maxEur !== undefined && maxEur >= amountEur ? { maxEur } : {}),
      displayUnit: nextUnit,
      horizon: patch.horizon ?? cur.horizon,
      ...(patch.horizon === "ponctuel" || (!patch.horizon && cur.horizon === "ponctuel")
        ? { yearOffset: patch.yearOffset ?? cur.yearOffset ?? 1 }
        : {}),
      ...(nextChannel ? { macroChannel: nextChannel } : {}),
      ...(nextSphere ? { sphere: nextSphere } : {}),
      ...(nextRampUp ? { rampUp: nextRampUp } : {}),
      ...("note" in cur && cur.note ? { note: cur.note } : {}),
    };
    setBudgetV2(next);
    onChange({
      budgetV2: next,
      costing: {
        ...measure.costing,
        budget: {
          display: budgetV2ToDisplayString(next),
          value:
            (next.kind === "depense" ? -1 : next.kind === "recette" ? 1 : 0) *
            fromCanonicalEur(next.amountEur, "Md€"),
        },
      },
    });
  }

  function setAxisState(axisId: BudgetVertAxisId, state: BudgetVertState) {
    const prev = ecoV2.axes[axisId];
    const nextAxes = { ...ecoV2.axes };
    if (state === "neutre") {
      delete nextAxes[axisId];
    } else {
      nextAxes[axisId] = {
        state,
        justification: prev?.justification,
        sourceUrl: prev?.sourceUrl,
      };
    }
    const nextEco: MeasureEcologyV2 = { ...ecoV2, axes: nextAxes };
    setEcoV2(nextEco);
    onChange({ ecologieV2: nextEco });
  }

  function setAxisMeta(
    axisId: BudgetVertAxisId,
    field: "justification" | "sourceUrl",
    value: string,
  ) {
    const prev = ecoV2.axes[axisId] ?? { state: "non_evalue" as BudgetVertState };
    const nextEco: MeasureEcologyV2 = {
      ...ecoV2,
      axes: {
        ...ecoV2.axes,
        [axisId]: { ...prev, [field]: value || undefined },
      },
    };
    setEcoV2(nextEco);
    onChange({ ecologieV2: nextEco });
  }

  function setPhysicalField(
    field: "co2TonnesPerYear" | "solsHectares" | "eauMillionM3PerYear",
    raw: string,
    sign: -1 | 1,
    multiplier = 1,
  ) {
    const num = parsePositiveFloat(raw);
    const nextPhys = { ...(ecoV2.physical ?? {}) };
    if (num === undefined) {
      delete nextPhys[field];
    } else {
      nextPhys[field] = sign * num * multiplier;
    }
    const nextEco: MeasureEcologyV2 = { ...ecoV2, physical: nextPhys };
    setEcoV2(nextEco);
    onChange({ ecologieV2: nextEco });
  }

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
    const contentChanged =
      measure.title.trim() !== saved.title.trim() ||
      measure.body !== saved.body ||
      JSON.stringify(nextSmart) !== saved.smart;

    const syncedCosting: IndicativeCosting = {
      ...measure.costing,
      budget: {
        display: budgetV2ToDisplayString(budgetV2),
        ...(budgetV2.status === "chiffre"
          ? {
              value:
                (budgetV2.kind === "depense"
                  ? -1
                  : budgetV2.kind === "recette"
                    ? 1
                    : 0) * fromCanonicalEur(budgetV2.amountEur, "Md€"),
            }
          : {}),
      },
    };

    onSave({
      title: measure.title,
      body: measure.body,
      status: measure.status ?? "idee",
      costing: syncedCosting,
      budgetV2,
      ecologieV2: ecoV2,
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

  function handleAddRelation() {
    if (!relTargetId) return;
    startRelTransition(async () => {
      const res = await addMeasureRelationAction({
        programId,
        sourceMeasureId: measure.id,
        targetMeasureId: relTargetId,
        type: relType,
        note: relNote.trim() || undefined,
      });
      if ("ok" in res) {
        setRelations((prev) => [
          ...prev.filter((r) => r.id !== res.relation.id),
          res.relation,
        ]);
        setRelNote("");
      }
    });
  }

  function handleRemoveRelation(relationId: string) {
    startRelTransition(async () => {
      await removeMeasureRelationAction({
        programId,
        sourceMeasureId: measure.id,
        relationId,
      });
      setRelations((prev) => prev.filter((r) => r.id !== relationId));
    });
  }

  const co2Sign: -1 | 1 =
    (ecoV2.physical?.co2TonnesPerYear ?? -1) > 0 ? 1 : -1;
  const solsSign: -1 | 1 = (ecoV2.physical?.solsHectares ?? -1) > 0 ? 1 : -1;
  const eauSign: -1 | 1 =
    (ecoV2.physical?.eauMillionM3PerYear ?? -1) > 0 ? 1 : -1;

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
            className={`relative inline-block h-4 w-7 rounded-full ${isKey ? "bg-or" : "bg-encre-ghost"}`}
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
          objectifs la détache de sa source.
        </div>
      )}

      {/* Statut éditorial + Texte */}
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

        <label className="label mb-1 block" htmlFor="m-title">
          Titre de la mesure
        </label>
        <input
          id="m-title"
          className="field text-base font-medium"
          value={measure.title}
          onChange={(e) => onChange({ title: e.target.value })}
        />

        <label className="label mb-1 mt-4 block" htmlFor="m-body">
          Corps de la mesure
        </label>
        <textarea
          id="m-body"
          className="field min-h-[90px]"
          value={measure.body}
          onChange={(e) => onChange({ body: e.target.value })}
        />
      </div>

      {/* Volet 1 — Budget structuré (€ canoniques) */}
      <div className="card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="font-medium">Volet 1 · Chiffrage budgétaire (€)</span>
            <IndicatifTag />
          </div>
          <div className="flex overflow-hidden rounded-full border border-trait text-xs">
            {(
              [
                ["chiffre", "Chiffrée (€)"],
                ["sans_impact_budgetaire", "Réglementaire (0 €)"],
                ["non_chiffre", "À chiffrer"],
              ] as const
            ).map(([st, lbl]) => (
              <button
                key={st}
                type="button"
                onClick={() => {
                  if (st === "chiffre") {
                    updateBudgetChiffre({});
                  } else {
                    const next: MeasureBudgetV2 = { status: st };
                    setBudgetV2(next);
                    onChange({ budgetV2: next });
                  }
                }}
                className={`px-3 py-1.5 ${
                  budgetV2.status === st
                    ? "bg-encre text-creme-50"
                    : "bg-surface text-encre-soft hover:bg-creme-100"
                }`}
              >
                {lbl}
              </button>
            ))}
          </div>
        </div>

        {budgetV2.status === "non_chiffre" && (
          <p className="text-xs text-encre-muted">
            Cette mesure sera signalée explicitement comme <b>« Non encore chiffrée »</b> dans la couverture budgétaire (jamais comptée silencieusement à 0 €).
          </p>
        )}

        {budgetV2.status === "sans_impact_budgetaire" && (
          <p className="text-xs text-encre-muted">
            Mesure normative ou réglementaire sans coût budgétaire direct (0 €). Comptabilisée séparément dans la page Empreinte.
          </p>
        )}

        {budgetV2.status === "chiffre" && (
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <div className="label mb-1">Nature</div>
                <select
                  className="field text-sm"
                  value={budgetV2.kind}
                  onChange={(e) =>
                    updateBudgetChiffre({ kind: e.target.value as BudgetKind })
                  }
                >
                  {BUDGET_KINDS.map((k) => (
                    <option key={k} value={k}>
                      {KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="label mb-1">Montant (positif)</div>
                <input
                  type="text"
                  inputMode="decimal"
                  className="field text-sm"
                  placeholder="Ex. 2,5"
                  value={amountText}
                  onChange={(e) => updateBudgetChiffre({ amountStr: e.target.value })}
                />
              </div>
              <div>
                <div className="label mb-1">Unité</div>
                <select
                  className="field text-sm"
                  value={budgetV2.displayUnit}
                  onChange={(e) =>
                    updateBudgetChiffre({
                      displayUnit: e.target.value as BudgetDisplayUnit,
                    })
                  }
                >
                  {BUDGET_DISPLAY_UNITS.map((u) => (
                    <option key={u} value={u}>
                      {u}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="label mb-1">Horizon</div>
                <select
                  className="field text-sm"
                  value={budgetV2.horizon}
                  onChange={(e) =>
                    updateBudgetChiffre({ horizon: e.target.value as BudgetHorizon })
                  }
                >
                  {BUDGET_HORIZONS.map((h) => (
                    <option key={h} value={h}>
                      {HORIZON_LABELS[h]}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {budgetV2.horizon === "ponctuel" && (
              <div className="flex items-center gap-2 text-xs">
                <span className="label">Année d&apos;imputation :</span>
                {([1, 2, 3, 4, 5] as YearOffset[]).map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => updateBudgetChiffre({ yearOffset: y })}
                    className={`rounded-full border px-2.5 py-0.5 ${
                      (budgetV2.yearOffset ?? 1) === y
                        ? "border-encre bg-encre text-creme-50"
                        : "border-trait bg-creme-100 text-encre-muted"
                    }`}
                  >
                    An {y}
                  </button>
                ))}
              </div>
            )}

            {/* Niveau 1 — Bouclage macroéconomique v3 (3 sélecteurs compacts optionnels) */}
            <div className="grid grid-cols-1 gap-2 rounded-lg border border-trait/80 bg-creme-50 p-2.5 sm:grid-cols-3">
              <div>
                <div className="label mb-1">Canal macro (v3)</div>
                <select
                  className="field text-xs"
                  value={budgetV2.macroChannel ?? ""}
                  onChange={(e) =>
                    updateBudgetChiffre({
                      macroChannel: e.target.value as MacroChannel | "",
                    })
                  }
                >
                  <option value="">Auto (selon nature)</option>
                  {MACRO_CHANNELS.map((ch) => (
                    <option key={ch} value={ch}>
                      {ch.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="label mb-1">Sphère publique</div>
                <select
                  className="field text-xs"
                  value={budgetV2.sphere ?? ""}
                  onChange={(e) =>
                    updateBudgetChiffre({
                      sphere: e.target.value as PublicSphere | "",
                    })
                  }
                >
                  <option value="">Auto (État / Sécu / Local)</option>
                  {PUBLIC_SPHERES.map((sp) => (
                    <option key={sp} value={sp}>
                      {sp === "etat"
                        ? "État"
                        : sp === "secu"
                          ? "Sécurité sociale"
                          : "Collectivités locales"}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <div className="label mb-1">Montée en charge</div>
                <select
                  className="field text-xs"
                  value={budgetV2.rampUp ?? ""}
                  onChange={(e) =>
                    updateBudgetChiffre({
                      rampUp: e.target.value as RampUpProfile | "",
                    })
                  }
                >
                  <option value="">Immédiat (défaut)</option>
                  {RAMP_UP_PROFILES.map((rp) => (
                    <option key={rp} value={rp}>
                      {rp.replaceAll("_", " ")}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-trait bg-creme-100 px-3 py-2 text-xs">
              <span>
                Aperçu : <b>{budgetV2ToDisplayString(budgetV2)}</b>
                {budgetV2.horizon === "annuel" && (
                  <span className="text-encre-muted">
                    {" "}
                    · {formatEur(budgetV2.amountEur * 5)} sur 5 ans
                  </span>
                )}
              </span>
              <button
                type="button"
                onClick={() => setShowRange((v) => !v)}
                className="text-verifie hover:underline"
              >
                {showRange ? "Masquer la fourchette" : "+ Fourchette basse / haute"}
              </button>
            </div>

            {showRange && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <div className="label mb-1">
                    Estimation basse ({budgetV2.displayUnit})
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="field text-sm"
                    placeholder="Optionnel"
                    value={minText}
                    onChange={(e) => updateBudgetChiffre({ minStr: e.target.value })}
                  />
                </div>
                <div>
                  <div className="label mb-1">
                    Estimation haute ({budgetV2.displayUnit})
                  </div>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="field text-sm"
                    placeholder="Optionnel"
                    value={maxText}
                    onChange={(e) => updateBudgetChiffre({ maxStr: e.target.value })}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Volet 2 — Écologie Budget Vert (6 axes / 9 limites planétaires) */}
      <div className="card p-5 space-y-4">
        <div>
          <div className="font-medium">
            Volet 2 · Écologie — Grille Budget Vert (6 axes / 9 limites planétaires)
          </div>
          <p className="mt-1 text-xs text-encre-muted">
            Par défaut tout est <b>Neutre</b> (0 clic). Qualifiez uniquement les 1 ou 2 axes réellement touchés. <b>Aucune compensation</b> entre axes ni score unique.
          </p>
        </div>

        <div className="divide-y divide-trait rounded-lg border border-trait">
          {ecologieMethodoV2.axes.map((axis) => {
            const axisId = axis.id as BudgetVertAxisId;
            const current = ecoV2.axes[axisId];
            const state: BudgetVertState = current?.state ?? "neutre";
            const guideOpen = openGuideAxis === axisId;

            return (
              <div key={axisId} className="p-3 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-sm font-medium">{axis.label}</span>
                    <button
                      type="button"
                      onClick={() =>
                        setOpenGuideAxis(guideOpen ? null : axisId)
                      }
                      className="rounded-full border border-trait px-1.5 py-0.2 text-[11px] text-encre-muted hover:border-encre"
                      title="Critères objectifs Budget Vert et exemples"
                    >
                      ?
                    </button>
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {BUDGET_VERT_STATES.map((st) => (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setAxisState(axisId, st)}
                        className={`rounded-full border px-2 py-0.5 text-[11px] transition ${
                          state === st
                            ? STATE_UI[st].activeCls
                            : "border-trait bg-surface text-encre-muted hover:border-encre-muted"
                        }`}
                      >
                        {STATE_UI[st].short}
                      </button>
                    ))}
                  </div>
                </div>

                {guideOpen && (
                  <div className="rounded-md border border-trait bg-creme-100 p-2.5 text-xs text-encre-soft space-y-1">
                    <div>
                      <b className="text-verifie">Favorable :</b> {axis.criteria.favorable}
                    </div>
                    <div>
                      <b className="text-or">Mixte :</b> {axis.criteria.mixte}
                    </div>
                    <div>
                      <b className="text-conteste">Défavorable :</b>{" "}
                      {axis.criteria.defavorable}
                    </div>
                  </div>
                )}

                {state !== "neutre" && (
                  <div className="grid gap-2 sm:grid-cols-2">
                    <input
                      type="text"
                      className="field text-xs"
                      placeholder="Justification courte (pourquoi cet état sur cet axe ?)"
                      value={current?.justification ?? ""}
                      onChange={(e) =>
                        setAxisMeta(axisId, "justification", e.target.value)
                      }
                    />
                    <input
                      type="url"
                      className="field text-xs"
                      placeholder="Source https://… (ADEME, PLF, CEREMA…)"
                      value={current?.sourceUrl ?? ""}
                      onChange={(e) =>
                        setAxisMeta(axisId, "sourceUrl", e.target.value)
                      }
                    />
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Étage 2 — Quantification physique optionnelle */}
        <div className="rounded-lg border border-trait bg-creme-100/60 p-3">
          <button
            type="button"
            onClick={() => setShowPhysical((v) => !v)}
            className="flex w-full items-center justify-between text-xs font-medium"
          >
            <span>
              Étage 2 · Quantification physique sourcée (optionnel : CO₂, Sols, Eau)
            </span>
            <span className="text-encre-muted">{showPhysical ? "−" : "+"}</span>
          </button>

          {showPhysical && (
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <div className="label mb-1">CO₂ (kt CO₂eq / an)</div>
                <div className="flex gap-1">
                  <select
                    className="field w-20 text-xs"
                    value={co2Sign}
                    onChange={(e) => {
                      const s = Number(e.target.value) as -1 | 1;
                      const curAbs =
                        ecoV2.physical?.co2TonnesPerYear !== undefined
                          ? Math.abs(ecoV2.physical.co2TonnesPerYear) / 1000
                          : undefined;
                      if (curAbs !== undefined) {
                        setPhysicalField("co2TonnesPerYear", String(curAbs), s, 1000);
                      }
                    }}
                  >
                    <option value={-1}>Évité (−)</option>
                    <option value={1}>Émis (+)</option>
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="field flex-1 text-xs"
                    placeholder="Ex. 400"
                    defaultValue={
                      ecoV2.physical?.co2TonnesPerYear !== undefined
                        ? String(Math.abs(ecoV2.physical.co2TonnesPerYear) / 1000)
                        : ""
                    }
                    onChange={(e) =>
                      setPhysicalField("co2TonnesPerYear", e.target.value, co2Sign, 1000)
                    }
                  />
                </div>
              </div>

              <div>
                <div className="label mb-1">Sols (ha sur le mandat)</div>
                <div className="flex gap-1">
                  <select
                    className="field w-24 text-xs"
                    value={solsSign}
                    onChange={(e) => {
                      const s = Number(e.target.value) as -1 | 1;
                      const curAbs =
                        ecoV2.physical?.solsHectares !== undefined
                          ? Math.abs(ecoV2.physical.solsHectares)
                          : undefined;
                      if (curAbs !== undefined) {
                        setPhysicalField("solsHectares", String(curAbs), s, 1);
                      }
                    }}
                  >
                    <option value={-1}>Renaturé (−)</option>
                    <option value={1}>Artif. (+)</option>
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="field flex-1 text-xs"
                    placeholder="Ex. 150"
                    defaultValue={
                      ecoV2.physical?.solsHectares !== undefined
                        ? String(Math.abs(ecoV2.physical.solsHectares))
                        : ""
                    }
                    onChange={(e) =>
                      setPhysicalField("solsHectares", e.target.value, solsSign, 1)
                    }
                  />
                </div>
              </div>

              <div>
                <div className="label mb-1">Eau (Mm³ / an)</div>
                <div className="flex gap-1">
                  <select
                    className="field w-24 text-xs"
                    value={eauSign}
                    onChange={(e) => {
                      const s = Number(e.target.value) as -1 | 1;
                      const curAbs =
                        ecoV2.physical?.eauMillionM3PerYear !== undefined
                          ? Math.abs(ecoV2.physical.eauMillionM3PerYear)
                          : undefined;
                      if (curAbs !== undefined) {
                        setPhysicalField("eauMillionM3PerYear", String(curAbs), s, 1);
                      }
                    }}
                  >
                    <option value={-1}>Écon. (−)</option>
                    <option value={1}>Prélèv. (+)</option>
                  </select>
                  <input
                    type="text"
                    inputMode="decimal"
                    className="field flex-1 text-xs"
                    placeholder="Ex. 12"
                    defaultValue={
                      ecoV2.physical?.eauMillionM3PerYear !== undefined
                        ? String(Math.abs(ecoV2.physical.eauMillionM3PerYear))
                        : ""
                    }
                    onChange={(e) =>
                      setPhysicalField(
                        "eauMillionM3PerYear",
                        e.target.value,
                        eauSign,
                        1,
                      )
                    }
                  />
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Liens entre mesures (financement & cohérence) */}
      <div className="card p-5 space-y-3">
        <div className="flex items-center gap-2">
          <span className="font-medium">Liens avec d&apos;autres mesures</span>
          <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[11px] text-encre-muted">
            Financement & cohérence
          </span>
        </div>

        {relations.length > 0 && (
          <div className="space-y-1.5">
            {relations.map((r) => {
              const tgt = allMeasures.find((x) => x.id === r.targetMeasureId);
              return (
                <div
                  key={r.id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-trait bg-creme-100 px-3 py-1.5 text-xs"
                >
                  <span>
                    <b>{RELATION_LABELS[r.type]}</b> : {tgt?.title ?? r.targetMeasureId}
                    {r.note ? <span className="text-encre-muted"> — {r.note}</span> : null}
                  </span>
                  <button
                    type="button"
                    disabled={relPending}
                    onClick={() => handleRemoveRelation(r.id)}
                    className="text-encre-ghost hover:text-conteste"
                  >
                    ✕
                  </button>
                </div>
              );
            })}
          </div>
        )}

        {otherMeasures.length > 0 && (
          <div className="flex flex-wrap gap-2">
            <select
              className="field w-40 text-xs"
              value={relType}
              onChange={(e) => setRelType(e.target.value as MeasureRelationType)}
            >
              {(Object.keys(RELATION_LABELS) as MeasureRelationType[]).map((t) => (
                <option key={t} value={t}>
                  {RELATION_LABELS[t]}
                </option>
              ))}
            </select>
            <select
              className="field min-w-44 flex-1 text-xs"
              value={relTargetId}
              onChange={(e) => setRelTargetId(e.target.value)}
            >
              {otherMeasures.map((m) => (
                <option key={m.id} value={m.id}>
                  [{m.blocTitle}] {m.title}
                </option>
              ))}
            </select>
            <input
              type="text"
              className="field w-36 text-xs"
              placeholder="Note (opt.)"
              value={relNote}
              onChange={(e) => setRelNote(e.target.value)}
            />
            <button
              type="button"
              disabled={relPending || !relTargetId}
              onClick={handleAddRelation}
              className="btn px-3 py-1.5 text-xs"
            >
              + Lier
            </button>
          </div>
        )}
      </div>

      {/* Objectif SMART */}
      <div className="card p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span className="font-medium">Objectif SMART</span>
            <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[11px] text-encre-muted">
              Optionnel
            </span>
          </div>
          <button
            type="button"
            onClick={() => {
              const next = !smartOn;
              setSmartOn(next);
              if (!next) onChange({ smart: undefined });
              else patchSmart({});
            }}
            className={`relative inline-block h-4 w-7 rounded-full ${smartOn ? "bg-encre" : "bg-encre-ghost"}`}
            aria-label="Activer l'objectif SMART"
          >
            <span
              className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${smartOn ? "left-3.5" : "left-0.5"}`}
            />
          </button>
        </div>
        {smartOn && (
          <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <div className="label mb-1">Indicateur</div>
              <input
                className="field"
                value={smart.indicateur}
                onChange={(e) => patchSmart({ indicateur: e.target.value })}
              />
            </div>
            <div>
              <div className="label mb-1">Valeur cible</div>
              <input
                className="field"
                value={smart.valeurCible}
                onChange={(e) => patchSmart({ valeurCible: e.target.value })}
              />
            </div>
            <div>
              <div className="label mb-1">Échéance</div>
              <input
                className="field"
                value={smart.echeance}
                onChange={(e) => patchSmart({ echeance: e.target.value })}
              />
            </div>
            <div>
              <div className="label mb-1">Point de départ</div>
              <input
                className="field"
                value={smart.pointDepart ?? ""}
                onChange={(e) => patchSmart({ pointDepart: e.target.value })}
              />
            </div>
          </div>
        )}
      </div>

      {/* Sources */}
      <div className="card p-5">
        <SourcesEditor
          sources={measure.sources}
          onChange={(sources) => onChange({ sources })}
        />
      </div>

      {/* Barre d'actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <StarCount n={measure.stars} />
          <DeleteButton
            label="Supprimer cette mesure"
            onDelete={onDelete}
          />
        </div>
        <button
          onClick={save}
          disabled={saving}
          className="btn btn-primary px-5 py-2 text-sm"
        >
          {saving ? "Enregistrement…" : "Enregistrer la mesure"}
        </button>
      </div>
    </div>
  );
}
