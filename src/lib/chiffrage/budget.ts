import type { BudgetHypotheses, BudgetPoste } from "@/types";
import methodologieV1 from "../../../methodologie/v1/budget.json";
import type { BudgetResult } from "./types";

// Moteur budgétaire déterministe.
// Entrées : postes bruts (données d'activité auditées) + version de méthodologie.
// Sortie : totaux + trajectoire. Rejouable : mêmes entrées + version = même sortie.
// Ne fusionne JAMAIS avec l'écologie. Ne somme JAMAIS des mesures indicatives.

const METHODOLOGIES: Record<string, typeof methodologieV1> = {
  v1: methodologieV1,
};

function round1(n: number): number {
  return Math.round(n * 10) / 10;
}

export function computeBudget(
  postes: BudgetPoste[],
  hypotheses: BudgetHypotheses,
  methodologyVersion = "v1",
): BudgetResult {
  const methodo = METHODOLOGIES[methodologyVersion] ?? METHODOLOGIES.v1;

  const depenses = postes
    .filter((p) => p.kind === "depense")
    .reduce((s, p) => s + p.montantParAn, 0);
  const recettes = postes
    .filter((p) => p.kind === "recette")
    .reduce((s, p) => s + p.montantParAn, 0);
  const redeploiements = postes
    .filter((p) => p.kind === "redeploiement")
    .reduce((s, p) => s + p.montantParAn, 0);

  // Effet de retour : une part des dépenses nouvelles revient en recettes
  // (élasticité emploi), tracé explicitement — jamais caché dans le solde.
  const effetRetour = methodo.regles.effetRetourActif
    ? round1(depenses * hypotheses.elasticiteEmploi * 0.4)
    : 0;

  // Solde = recettes - dépenses + effet de retour. Les redéploiements sont neutres.
  const solde = round1(recettes - depenses + effetRetour);

  // Trajectoire : le solde évolue avec la croissance (recettes) et l'inflation (dépenses).
  const { debut, fin } = methodo.horizon;
  const trajectoire: BudgetResult["trajectoire"] = [];
  for (let annee = debut; annee <= fin; annee++) {
    const t = annee - debut;
    const rec = recettes * Math.pow(1 + hypotheses.croissance, t) + effetRetour;
    const dep = depenses * Math.pow(1 + hypotheses.inflation, t);
    trajectoire.push({ annee, solde: round1(rec - dep) });
  }

  return {
    methodologyVersion,
    depenses: round1(depenses),
    recettes: round1(recettes),
    redeploiements: round1(redeploiements),
    effetRetour,
    solde,
    trajectoire,
  };
}
