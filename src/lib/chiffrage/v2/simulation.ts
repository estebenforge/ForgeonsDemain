import { computeBudgetV2, type BudgetSummaryV2 } from "./budget";
import { computeEmpreinteV2, type EmpreinteSummaryV2 } from "./ecologie";
import {
  BUDGET_VERT_AXES,
  BUDGET_VERT_STATES,
  type BudgetVertAxisId,
  type BudgetVertState,
  type CitizenSimulationOverlayV2,
  type MacroHypothesesV2,
  type MeasureCostingInputV2,
} from "./types";

export interface AppliedOverlayResultV2 {
  effectiveMeasures: MeasureCostingInputV2[];
  overriddenBudgetCount: number;
  overriddenAxisChangesCount: number;
  overriddenPhysicalCount: number;
}

/**
 * Applique un overlay de simulation citoyenne sur les mesures officielles.
 * Corrige le bug v1 : toute mesure non surchargée hérite intégralement du chiffrage officiel.
 */
export function applyCitizenOverlayV2(
  officialMeasures: readonly MeasureCostingInputV2[],
  overlay: CitizenSimulationOverlayV2,
): AppliedOverlayResultV2 {
  let overriddenBudgetCount = 0;
  let overriddenAxisChangesCount = 0;
  let overriddenPhysicalCount = 0;

  const effectiveMeasures: MeasureCostingInputV2[] = officialMeasures.map((m) => {
    const ov = overlay.overrides[m.measureId];
    if (!ov) return m;

    const nextBudget = ov.budget ?? m.budget;
    if (ov.budget) overriddenBudgetCount++;

    const mergedAxes = { ...m.ecologie.axes };
    if (ov.axes) {
      for (const axisId of BUDGET_VERT_AXES) {
        const axisOv = ov.axes[axisId];
        if (axisOv) {
          const prevState = m.ecologie.axes[axisId]?.state ?? "neutre";
          if (axisOv.state !== prevState) overriddenAxisChangesCount++;
          mergedAxes[axisId] = axisOv;
        }
      }
    }

    let nextPhysical = m.ecologie.physical;
    if (ov.physical) {
      const hasAny =
        ov.physical.co2TonnesPerYear !== undefined ||
        ov.physical.solsHectares !== undefined ||
        ov.physical.eauMillionM3PerYear !== undefined;
      if (hasAny) {
        overriddenPhysicalCount++;
        nextPhysical = {
          ...(m.ecologie.physical ?? {}),
          ...ov.physical,
        };
      }
    }

    return {
      ...m,
      budget: nextBudget,
      ecologie: {
        axes: mergedAxes,
        ...(nextPhysical ? { physical: nextPhysical } : {}),
      },
    };
  });

  return {
    effectiveMeasures,
    overriddenBudgetCount,
    overriddenAxisChangesCount,
    overriddenPhysicalCount,
  };
}

export interface SimulationDiffV2 {
  officialBudget: BudgetSummaryV2;
  simulatedBudget: BudgetSummaryV2;
  officialEmpreinte: EmpreinteSummaryV2;
  simulatedEmpreinte: EmpreinteSummaryV2;
  budgetDelta: {
    depensesAnnualizedEur: number;
    recettesAnnualizedEur: number;
    soldeAnnualizedEur: number;
    unestimatedCountDelta: number;
  };
  axisShifts: Record<
    BudgetVertAxisId,
    Record<
      BudgetVertState,
      {
        measureCountDelta: number;
        annualizedDepensesEurDelta: number;
        annualizedRecettesEurDelta: number;
      }
    >
  >;
  reclassifiedMeasures: Array<{
    measureId: string;
    measureTitle: string;
    axisId: BudgetVertAxisId;
    from: BudgetVertState;
    to: BudgetVertState;
  }>;
}

/**
 * Diff déterministe entre le chiffrage officiel et une simulation citoyenne v2.
 * Strictement sans `ecoScore` : montre les écarts € et les requalifications Budget Vert axe par axe.
 */
export function computeSimulationDiffV2(
  officialMeasures: readonly MeasureCostingInputV2[],
  overlay: CitizenSimulationOverlayV2,
  officialMacro?: Partial<MacroHypothesesV2> | null,
): SimulationDiffV2 {
  const { effectiveMeasures } = applyCitizenOverlayV2(officialMeasures, overlay);

  const officialBudget = computeBudgetV2(officialMeasures, officialMacro);
  const simulatedBudget = computeBudgetV2(effectiveMeasures, {
    ...(officialMacro ?? {}),
    ...(overlay.macro ?? {}),
  });

  const officialEmpreinte = computeEmpreinteV2(officialMeasures);
  const simulatedEmpreinte = computeEmpreinteV2(effectiveMeasures);

  const axisShifts = {} as SimulationDiffV2["axisShifts"];
  for (const axisId of BUDGET_VERT_AXES) {
    axisShifts[axisId] = {} as SimulationDiffV2["axisShifts"][BudgetVertAxisId];
    for (const st of BUDGET_VERT_STATES) {
      const offB = officialEmpreinte.axes[axisId].buckets[st];
      const simB = simulatedEmpreinte.axes[axisId].buckets[st];
      axisShifts[axisId][st] = {
        measureCountDelta: simB.measureCount - offB.measureCount,
        annualizedDepensesEurDelta:
          simB.annualizedDepensesEur - offB.annualizedDepensesEur,
        annualizedRecettesEurDelta:
          simB.annualizedRecettesEur - offB.annualizedRecettesEur,
      };
    }
  }

  const reclassifiedMeasures: SimulationDiffV2["reclassifiedMeasures"] = [];
  for (let i = 0; i < officialMeasures.length; i++) {
    const offM = officialMeasures[i];
    const simM = effectiveMeasures[i];
    for (const axisId of BUDGET_VERT_AXES) {
      const from = offM.ecologie.axes[axisId]?.state ?? "neutre";
      const to = simM.ecologie.axes[axisId]?.state ?? "neutre";
      if (from !== to) {
        reclassifiedMeasures.push({
          measureId: offM.measureId,
          measureTitle: offM.title,
          axisId,
          from,
          to,
        });
      }
    }
  }

  return {
    officialBudget,
    simulatedBudget,
    officialEmpreinte,
    simulatedEmpreinte,
    budgetDelta: {
      depensesAnnualizedEur:
        simulatedBudget.depenses.annualizedAvgEur -
        officialBudget.depenses.annualizedAvgEur,
      recettesAnnualizedEur:
        simulatedBudget.recettes.annualizedAvgEur -
        officialBudget.recettes.annualizedAvgEur,
      soldeAnnualizedEur:
        simulatedBudget.measuresNetBalance.annualizedAvgEur -
        officialBudget.measuresNetBalance.annualizedAvgEur,
      unestimatedCountDelta:
        simulatedBudget.coverage.unestimatedCount -
        officialBudget.coverage.unestimatedCount,
    },
    axisShifts,
    reclassifiedMeasures,
  };
}
