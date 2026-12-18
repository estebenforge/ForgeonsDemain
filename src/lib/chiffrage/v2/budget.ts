import budgetMethodoV2 from "../../../../methodologie/v2/budget.json";
import type {
  BudgetKind,
  MacroHypothesesV2,
  MeasureCostingInputV2,
} from "./types";

export const DEFAULT_MACRO_V2: MacroHypothesesV2 = {
  depensesReferenceEur: budgetMethodoV2.defaultMacro.depensesReferenceEur,
  recettesReferenceEur: budgetMethodoV2.defaultMacro.recettesReferenceEur,
  croissancePibAnnuelle: budgetMethodoV2.defaultMacro.croissancePibAnnuelle,
  inflationAnnuelle: budgetMethodoV2.defaultMacro.inflationAnnuelle,
  elasticiteEmploi: budgetMethodoV2.defaultMacro.elasticiteEmploi,
  effetRetourActif: budgetMethodoV2.defaultMacro.effetRetourActif,
  periodeAnnees: budgetMethodoV2.defaultMacro.periodeAnnees,
  displayUnit: "Md€",
};

export interface BudgetKindTotalsV2 {
  mandatEur: number;
  mandatMinEur: number;
  mandatMaxEur: number;
  annualizedAvgEur: number;
  annualizedMinEur: number;
  annualizedMaxEur: number;
  recurringAnnualEur: number;
  ponctuelTotalEur: number;
  measureCount: number;
}

export interface BudgetSummaryV2 {
  methodologyVersion: "v2";
  mandatYears: number;
  coverage: {
    totalMeasures: number;
    estimatedCount: number;
    nonBudgetaryCount: number;
    unestimatedCount: number;
    coverageRatio: number | null;
    unestimatedMeasureIds: string[];
  };
  depenses: BudgetKindTotalsV2;
  recettes: BudgetKindTotalsV2;
  redeploiements: BudgetKindTotalsV2;
  hasUncertaintyRange: boolean;
  measuresNetBalance: {
    annualizedAvgEur: number;
    annualizedMinEur: number;
    annualizedMaxEur: number;
    mandatEur: number;
    mandatMinEur: number;
    mandatMaxEur: number;
  };
  effetRetour: {
    actif: boolean;
    annualizedEur: number;
    mandatEur: number;
  };
  macroProjection: {
    hypotheses: MacroHypothesesV2;
    soldeAn1Eur: number;
    soldeCumuleEur: number;
    trajectoire: Array<{
      yearIndex: number;
      calendarYear: number;
      recettesEur: number;
      depensesEur: number;
      ponctuelNetEur: number;
      effetRetourEur: number;
      soldeEur: number;
    }>;
  };
  byBloc: Array<{
    blocId: string;
    blocTitle: string;
    estimatedCount: number;
    nonBudgetaryCount: number;
    unestimatedCount: number;
    depensesAnnualizedEur: number;
    recettesAnnualizedEur: number;
    redeploiementsAnnualizedEur: number;
  }>;
}

function emptyTotals(): BudgetKindTotalsV2 {
  return {
    mandatEur: 0,
    mandatMinEur: 0,
    mandatMaxEur: 0,
    annualizedAvgEur: 0,
    annualizedMinEur: 0,
    annualizedMaxEur: 0,
    recurringAnnualEur: 0,
    ponctuelTotalEur: 0,
    measureCount: 0,
  };
}

/**
 * Calcule l'équilibre budgétaire v2 d'un programme de manière 100 % déterministe.
 * - Zéro mélange d'unités (tous les calculs sont en euros entiers canoniques).
 * - Les mesures `non_chiffre` sont comptées explicitement (jamais assimilées à 0 €).
 * - Les `redeploiement` ont un impact strictement nul sur le solde net.
 */
export function computeBudgetV2(
  measures: readonly MeasureCostingInputV2[],
  macroInput?: Partial<MacroHypothesesV2> | null,
): BudgetSummaryV2 {
  const mandatYears = budgetMethodoV2.mandatYears;
  const macro: MacroHypothesesV2 = {
    ...DEFAULT_MACRO_V2,
    ...(macroInput ?? {}),
  };
  const periode = Math.max(1, Math.min(10, Math.round(macro.periodeAnnees || mandatYears)));

  const totals: Record<BudgetKind, BudgetKindTotalsV2> = {
    depense: emptyTotals(),
    recette: emptyTotals(),
    redeploiement: emptyTotals(),
  };

  let estimatedCount = 0;
  let nonBudgetaryCount = 0;
  let unestimatedCount = 0;
  let hasUncertaintyRange = false;
  const unestimatedMeasureIds: string[] = [];

  // Contributions annuelles par année (index 1..periode) pour la trajectoire
  const yearlyRecettes = new Array<number>(periode + 1).fill(0);
  const yearlyDepenses = new Array<number>(periode + 1).fill(0);
  const yearlyPonctuelNet = new Array<number>(periode + 1).fill(0);

  const blocMap = new Map<
    string,
    {
      blocId: string;
      blocTitle: string;
      estimatedCount: number;
      nonBudgetaryCount: number;
      unestimatedCount: number;
      depensesMandatEur: number;
      recettesMandatEur: number;
      redeploiementsMandatEur: number;
    }
  >();

  for (const m of measures) {
    let bRow = blocMap.get(m.blocId);
    if (!bRow) {
      bRow = {
        blocId: m.blocId,
        blocTitle: m.blocTitle,
        estimatedCount: 0,
        nonBudgetaryCount: 0,
        unestimatedCount: 0,
        depensesMandatEur: 0,
        recettesMandatEur: 0,
        redeploiementsMandatEur: 0,
      };
      blocMap.set(m.blocId, bRow);
    }

    if (m.budget.status === "non_chiffre") {
      unestimatedCount++;
      bRow.unestimatedCount++;
      unestimatedMeasureIds.push(m.measureId);
      continue;
    }

    if (m.budget.status === "sans_impact_budgetaire") {
      nonBudgetaryCount++;
      bRow.nonBudgetaryCount++;
      continue;
    }

    // status === "chiffre"
    estimatedCount++;
    bRow.estimatedCount++;
    const b = m.budget;
    const effMin = b.minEur ?? b.amountEur;
    const effMax = b.maxEur ?? b.amountEur;
    if (effMin !== b.amountEur || effMax !== b.amountEur) {
      hasUncertaintyRange = true;
    }

    const bucket = totals[b.kind];
    bucket.measureCount++;

    let mandatEur = 0;
    let mandatMinEur = 0;
    let mandatMaxEur = 0;

    if (b.horizon === "annuel") {
      mandatEur = b.amountEur * mandatYears;
      mandatMinEur = effMin * mandatYears;
      mandatMaxEur = effMax * mandatYears;
      bucket.recurringAnnualEur += b.amountEur;
      for (let t = 1; t <= periode; t++) {
        if (b.kind === "depense") yearlyDepenses[t] += b.amountEur;
        else if (b.kind === "recette") yearlyRecettes[t] += b.amountEur;
      }
    } else if (b.horizon === "mandat") {
      mandatEur = b.amountEur;
      mandatMinEur = effMin;
      mandatMaxEur = effMax;
      const perYear = b.amountEur / mandatYears;
      for (let t = 1; t <= periode; t++) {
        if (b.kind === "depense") yearlyDepenses[t] += perYear;
        else if (b.kind === "recette") yearlyRecettes[t] += perYear;
      }
    } else {
      // ponctuel
      mandatEur = b.amountEur;
      mandatMinEur = effMin;
      mandatMaxEur = effMax;
      bucket.ponctuelTotalEur += b.amountEur;
      const offset = b.yearOffset ?? 1;
      if (offset >= 1 && offset <= periode) {
        if (b.kind === "depense") {
          yearlyDepenses[offset] += b.amountEur;
          yearlyPonctuelNet[offset] -= b.amountEur;
        } else if (b.kind === "recette") {
          yearlyRecettes[offset] += b.amountEur;
          yearlyPonctuelNet[offset] += b.amountEur;
        }
      }
    }

    bucket.mandatEur += mandatEur;
    bucket.mandatMinEur += mandatMinEur;
    bucket.mandatMaxEur += mandatMaxEur;

    if (b.kind === "depense") bRow.depensesMandatEur += mandatEur;
    else if (b.kind === "recette") bRow.recettesMandatEur += mandatEur;
    else bRow.redeploiementsMandatEur += mandatEur;
  }

  for (const kind of ["depense", "recette", "redeploiement"] as BudgetKind[]) {
    const t = totals[kind];
    t.annualizedAvgEur = Math.round(t.mandatEur / mandatYears);
    t.annualizedMinEur = Math.round(t.mandatMinEur / mandatYears);
    t.annualizedMaxEur = Math.round(t.mandatMaxEur / mandatYears);
  }

  const budgetRelevantCount = estimatedCount + unestimatedCount;
  const coverageRatio =
    budgetRelevantCount === 0 ? null : estimatedCount / budgetRelevantCount;

  // Solde brut des mesures seules (redeploiements = 0)
  const mandatNet = totals.recette.mandatEur - totals.depense.mandatEur;
  const mandatNetMin = totals.recette.mandatMinEur - totals.depense.mandatMaxEur;
  const mandatNetMax = totals.recette.mandatMaxEur - totals.depense.mandatMinEur;

  const annualizedNet = Math.round(mandatNet / mandatYears);
  const annualizedNetMin = Math.round(mandatNetMin / mandatYears);
  const annualizedNetMax = Math.round(mandatNetMax / mandatYears);

  // Effet de retour (opt-in, tracé sur une ligne séparée)
  const coeffRetour = budgetMethodoV2.defaultMacro.effetRetourCoefficient;
  const effetRetourAnnualized = macro.effetRetourActif
    ? Math.round(
        totals.depense.annualizedAvgEur * macro.elasticiteEmploi * coeffRetour,
      )
    : 0;
  const effetRetourMandat = effetRetourAnnualized * mandatYears;

  // Trajectoire macro annuelle
  const startYear = budgetMethodoV2.horizon.debut;
  const trajectoire: BudgetSummaryV2["macroProjection"]["trajectoire"] = [];
  let soldeCumuleEur = 0;

  for (let t = 1; t <= periode; t++) {
    const recRef =
      macro.recettesReferenceEur * Math.pow(1 + macro.croissancePibAnnuelle, t - 1);
    const depRef =
      macro.depensesReferenceEur * Math.pow(1 + macro.inflationAnnuelle, t - 1);
    const recettesEur = Math.round(recRef + yearlyRecettes[t]);
    const depensesEur = Math.round(depRef + yearlyDepenses[t]);
    const effetRetourAn = macro.effetRetourActif
      ? Math.round(yearlyDepenses[t] * macro.elasticiteEmploi * coeffRetour)
      : 0;
    const soldeEur = recettesEur - depensesEur + effetRetourAn;
    soldeCumuleEur += soldeEur;
    trajectoire.push({
      yearIndex: t,
      calendarYear: startYear + (t - 1),
      recettesEur,
      depensesEur,
      ponctuelNetEur: Math.round(yearlyPonctuelNet[t]),
      effetRetourEur: effetRetourAn,
      soldeEur,
    });
  }

  return {
    methodologyVersion: "v2",
    mandatYears,
    coverage: {
      totalMeasures: measures.length,
      estimatedCount,
      nonBudgetaryCount,
      unestimatedCount,
      coverageRatio,
      unestimatedMeasureIds,
    },
    depenses: totals.depense,
    recettes: totals.recette,
    redeploiements: totals.redeploiement,
    hasUncertaintyRange,
    measuresNetBalance: {
      annualizedAvgEur: annualizedNet,
      annualizedMinEur: annualizedNetMin,
      annualizedMaxEur: annualizedNetMax,
      mandatEur: mandatNet,
      mandatMinEur: mandatNetMin,
      mandatMaxEur: mandatNetMax,
    },
    effetRetour: {
      actif: macro.effetRetourActif,
      annualizedEur: effetRetourAnnualized,
      mandatEur: effetRetourMandat,
    },
    macroProjection: {
      hypotheses: macro,
      soldeAn1Eur: trajectoire[0]?.soldeEur ?? 0,
      soldeCumuleEur,
      trajectoire,
    },
    byBloc: Array.from(blocMap.values()).map((b) => ({
      blocId: b.blocId,
      blocTitle: b.blocTitle,
      estimatedCount: b.estimatedCount,
      nonBudgetaryCount: b.nonBudgetaryCount,
      unestimatedCount: b.unestimatedCount,
      depensesAnnualizedEur: Math.round(b.depensesMandatEur / mandatYears),
      recettesAnnualizedEur: Math.round(b.recettesMandatEur / mandatYears),
      redeploiementsAnnualizedEur: Math.round(b.redeploiementsMandatEur / mandatYears),
    })),
  };
}
