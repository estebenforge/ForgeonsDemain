import type { BudgetUnite, MacroBudget, Program } from "@/types";
import { flattenMeasures } from "@/lib/derived";

// Moteur MACRO-BUDGET : déterministe, transparent, « somme bête ».
// € : on additionne bêtement le chiffrage indicatif de toutes les mesures, puis on
// combine avec une base de référence (dépenses/recettes) et de grands paramètres
// (inflation, croissance), projetés sur une période choisie. Jamais fusionné avec
// l'écologie ; le CO₂ est sommé à part (non substituable), jamais converti en €.

export const DEFAULT_MACRO: MacroBudget = {
  depensesReference: 0,
  recettesReference: 0,
  inflation: 0.02,
  croissance: 0.012,
  periodeAnnees: 5,
  unite: "Md€",
};

export interface NaiveSums {
  /** Somme bête du budget des mesures (par an, dans l'unité commune du programme). */
  budgetAn: number;
  /** Somme bête du CO₂ des mesures (t eq/an). */
  co2An: number;
  /** Nombre de mesures ayant un € chiffré (le reste est qualitatif/absent). */
  countBudget: number;
  /** Nombre de mesures ayant un CO₂ chiffré. */
  countCo2: number;
  /** Nombre total de mesures. */
  total: number;
}

/** Additionne bêtement les chiffrages indicatifs des mesures (€ et CO₂). */
export function sumMeasures(program: Program): NaiveSums {
  const measures = flattenMeasures(program).map((mc) => mc.measure);
  let budgetAn = 0;
  let co2An = 0;
  let countBudget = 0;
  let countCo2 = 0;
  for (const m of measures) {
    const b = m.costing.budget.value;
    const c = m.costing.co2.value;
    if (typeof b === "number" && !Number.isNaN(b)) {
      budgetAn += b;
      if (b !== 0) countBudget += 1;
    }
    if (typeof c === "number" && !Number.isNaN(c)) {
      co2An += c;
      if (c !== 0) countCo2 += 1;
    }
  }
  return { budgetAn, co2An, countBudget, countCo2, total: measures.length };
}

export interface MacroBudgetResult {
  unite: BudgetUnite;
  periodeAnnees: number;
  /** Somme bête des mesures (par an, unité commune). */
  sommeMesuresAn: number;
  /** Solde annuel de référence (année 1) : recettes − dépenses + mesures. */
  soldeAn: number;
  /** Projections cumulées sur la période, dans l'unité. */
  recettesProj: number;
  depensesProj: number;
  mesuresProj: number;
  soldeProj: number;
  /** Solde par année (non cumulé), pour le graphe. */
  trajectoire: { annee: number; solde: number }[];
  /** CO₂ sommé (à part, jamais converti en €). */
  co2An: number;
  co2Proj: number;
  naive: NaiveSums;
}

function round(n: number, d = 2): number {
  const f = 10 ** d;
  return Math.round(n * f) / f;
}

export function computeMacroBudget(
  naive: NaiveSums,
  macro: MacroBudget = DEFAULT_MACRO,
): MacroBudgetResult {
  // « Somme bête » : on additionne les valeurs des mesures telles quelles, sans
  // conversion — l'unité est un simple label commun (mesures et base de référence
  // sont supposées exprimées dans la même unité choisie par le propriétaire).
  const sommeMesuresAn = naive.budgetAn;
  const N = Math.max(1, Math.round(macro.periodeAnnees));

  let recettesProj = 0;
  let depensesProj = 0;
  const trajectoire: { annee: number; solde: number }[] = [];
  for (let t = 0; t < N; t++) {
    const rec = macro.recettesReference * Math.pow(1 + macro.croissance, t);
    const dep = macro.depensesReference * Math.pow(1 + macro.inflation, t);
    recettesProj += rec;
    depensesProj += dep;
    trajectoire.push({ annee: t + 1, solde: round(rec - dep + sommeMesuresAn) });
  }
  const mesuresProj = sommeMesuresAn * N;
  const soldeProj = recettesProj - depensesProj + mesuresProj;
  const soldeAn = macro.recettesReference - macro.depensesReference + sommeMesuresAn;

  return {
    unite: macro.unite,
    periodeAnnees: N,
    sommeMesuresAn: round(sommeMesuresAn),
    soldeAn: round(soldeAn),
    recettesProj: round(recettesProj),
    depensesProj: round(depensesProj),
    mesuresProj: round(mesuresProj),
    soldeProj: round(soldeProj),
    trajectoire,
    co2An: round(naive.co2An, 1),
    co2Proj: round(naive.co2An * N, 1),
    naive,
  };
}
