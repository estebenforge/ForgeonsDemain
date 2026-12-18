import budgetMethodoV2 from "../../../../methodologie/v2/budget.json";
import ecologieMethodoV2 from "../../../../methodologie/v2/ecologie.json";
import {
  BUDGET_VERT_AXES,
  BUDGET_VERT_STATES,
  type BudgetVertAxisId,
  type BudgetVertState,
  type MeasureCostingInputV2,
} from "./types";

export interface AxisStateBucketV2 {
  state: BudgetVertState;
  measureCount: number;
  regulatoryMeasureCount: number;
  unestimatedBudgetMeasureCount: number;
  /** Montants >= 0 (annualisés sur mandat et cumulés 5 ans), ventilés par nature. */
  annualizedDepensesEur: number;
  annualizedRecettesEur: number;
  annualizedRedeploiementsEur: number;
  mandatDepensesEur: number;
  mandatRecettesEur: number;
  mandatRedeploiementsEur: number;
  measureIds: string[];
}

export interface AxisSummaryV2 {
  axisId: BudgetVertAxisId;
  label: string;
  shortLabel: string;
  planetaryBoundaryIds: string[];
  buckets: Record<BudgetVertState, AxisStateBucketV2>;
  /** Nombre de mesures touchant cet axe (tout état autre que "neutre"). */
  touchedMeasureCount: number;
}

export interface PhysicalIndicatorSummaryV2 {
  key: "co2" | "sols" | "eau";
  axisId: BudgetVertAxisId;
  label: string;
  canonicalUnit: "t CO₂eq/an" | "ha" | "Mm³/an";
  quantifiedCount: number;
  totalRelevantCount: number;
  coverageRatio: number | null;
  /** Somme des pressions réduites (<= 0). */
  reductionsTotal: number;
  /** Somme des pressions augmentées (>= 0). */
  augmentationsTotal: number;
  /** Solde intra-indicateur uniquement ; null si quantifiedCount === 0 (jamais 0 silencieux). */
  netTotal: number | null;
  unquantifiedRelevantMeasureIds: string[];
}

/**
 * Empreinte écologique v2 :
 * - 6 axes Budget Vert indépendants (zéro compensation entre axes, zéro soustraction favorable - défavorable)
 * - 3 indicateurs physiques optionnels (Étage 2) jamais additionnés entre eux
 * - Aucune propriété `score` ou `ecoScore` (interdit par construction TypeScript).
 */
export interface EmpreinteSummaryV2 {
  methodologyVersion: "v2";
  totalMeasures: number;
  axes: Record<BudgetVertAxisId, AxisSummaryV2>;
  physical: {
    co2: PhysicalIndicatorSummaryV2;
    sols: PhysicalIndicatorSummaryV2;
    eau: PhysicalIndicatorSummaryV2;
  };
}

function emptyBucket(state: BudgetVertState): AxisStateBucketV2 {
  return {
    state,
    measureCount: 0,
    regulatoryMeasureCount: 0,
    unestimatedBudgetMeasureCount: 0,
    annualizedDepensesEur: 0,
    annualizedRecettesEur: 0,
    annualizedRedeploiementsEur: 0,
    mandatDepensesEur: 0,
    mandatRecettesEur: 0,
    mandatRedeploiementsEur: 0,
    measureIds: [],
  };
}

function emptyPhysical(
  key: "co2" | "sols" | "eau",
  axisId: BudgetVertAxisId,
  label: string,
  canonicalUnit: "t CO₂eq/an" | "ha" | "Mm³/an",
): PhysicalIndicatorSummaryV2 {
  return {
    key,
    axisId,
    label,
    canonicalUnit,
    quantifiedCount: 0,
    totalRelevantCount: 0,
    coverageRatio: null,
    reductionsTotal: 0,
    augmentationsTotal: 0,
    netTotal: null,
    unquantifiedRelevantMeasureIds: [],
  };
}

export function computeEmpreinteV2(
  measures: readonly MeasureCostingInputV2[],
): EmpreinteSummaryV2 {
  const mandatYears = budgetMethodoV2.mandatYears;
  const axesMeta = new Map(
    ecologieMethodoV2.axes.map((a) => [a.id as BudgetVertAxisId, a]),
  );

  const axes = {} as Record<BudgetVertAxisId, AxisSummaryV2>;
  for (const axisId of BUDGET_VERT_AXES) {
    const meta = axesMeta.get(axisId)!;
    const buckets = {} as Record<BudgetVertState, AxisStateBucketV2>;
    for (const st of BUDGET_VERT_STATES) {
      buckets[st] = emptyBucket(st);
    }
    axes[axisId] = {
      axisId,
      label: meta.label,
      shortLabel: meta.shortLabel,
      planetaryBoundaryIds: [...meta.planetaryBoundaryIds],
      buckets,
      touchedMeasureCount: 0,
    };
  }

  const co2 = emptyPhysical(
    "co2",
    "climat_attenuation",
    ecologieMethodoV2.physicalIndicators.co2.label,
    "t CO₂eq/an",
  );
  const sols = emptyPhysical(
    "sols",
    "biodiversite_sols",
    ecologieMethodoV2.physicalIndicators.sols.label,
    "ha",
  );
  const eau = emptyPhysical(
    "eau",
    "eau",
    ecologieMethodoV2.physicalIndicators.eau.label,
    "Mm³/an",
  );

  for (const m of measures) {
    // Calcul exact des montants mandat de cette mesure (pour ventilation € par axe)
    let mandatDepense = 0;
    let mandatRecette = 0;
    let mandatRedeploiement = 0;
    const isRegulatory = m.budget.status === "sans_impact_budgetaire";
    const isUnestimated = m.budget.status === "non_chiffre";

    if (m.budget.status === "chiffre") {
      const mandatVal =
        m.budget.horizon === "annuel"
          ? m.budget.amountEur * mandatYears
          : m.budget.amountEur;
      if (m.budget.kind === "depense") mandatDepense = mandatVal;
      else if (m.budget.kind === "recette") mandatRecette = mandatVal;
      else mandatRedeploiement = mandatVal;
    }

    // Étage 1 : ventilation sur chacun des 6 axes indépendamment
    for (const axisId of BUDGET_VERT_AXES) {
      const state: BudgetVertState = m.ecologie.axes[axisId]?.state ?? "neutre";
      const axisSummary = axes[axisId];
      const bucket = axisSummary.buckets[state];
      bucket.measureCount++;
      bucket.measureIds.push(m.measureId);
      if (isRegulatory) bucket.regulatoryMeasureCount++;
      if (isUnestimated) bucket.unestimatedBudgetMeasureCount++;
      bucket.mandatDepensesEur += mandatDepense;
      bucket.mandatRecettesEur += mandatRecette;
      bucket.mandatRedeploiementsEur += mandatRedeploiement;
      if (state !== "neutre") axisSummary.touchedMeasureCount++;
    }

    // Étage 2 : indicateurs physiques optionnels (jamais additionnés entre eux)
    const phys = m.ecologie.physical;
    const recordPhysical = (
      target: PhysicalIndicatorSummaryV2,
      val: number | undefined,
    ) => {
      const axisState = m.ecologie.axes[target.axisId]?.state ?? "neutre";
      const hasVal = typeof val === "number" && Number.isFinite(val);
      const isRelevant = axisState !== "neutre" || hasVal;
      if (!isRelevant) return;
      target.totalRelevantCount++;
      if (hasVal) {
        target.quantifiedCount++;
        if (val < 0) target.reductionsTotal += val;
        else if (val > 0) target.augmentationsTotal += val;
      } else {
        target.unquantifiedRelevantMeasureIds.push(m.measureId);
      }
    };

    recordPhysical(co2, phys?.co2TonnesPerYear);
    recordPhysical(sols, phys?.solsHectares);
    recordPhysical(eau, phys?.eauMillionM3PerYear);
  }

  // Arrondis annualisés par bucket
  for (const axisId of BUDGET_VERT_AXES) {
    for (const st of BUDGET_VERT_STATES) {
      const b = axes[axisId].buckets[st];
      b.annualizedDepensesEur = Math.round(b.mandatDepensesEur / mandatYears);
      b.annualizedRecettesEur = Math.round(b.mandatRecettesEur / mandatYears);
      b.annualizedRedeploiementsEur = Math.round(
        b.mandatRedeploiementsEur / mandatYears,
      );
    }
  }

  for (const p of [co2, sols, eau]) {
    p.coverageRatio =
      p.totalRelevantCount === 0 ? null : p.quantifiedCount / p.totalRelevantCount;
    p.netTotal =
      p.quantifiedCount === 0 ? null : p.reductionsTotal + p.augmentationsTotal;
  }

  return {
    methodologyVersion: "v2",
    totalMeasures: measures.length,
    axes,
    physical: { co2, sols, eau },
  };
}
