// Sorties du moteur de chiffrage déterministe.
// Aucun de ces objets ne fusionne € et écologie, ni les capitaux entre eux.

export interface BudgetResult {
  methodologyVersion: string;
  depenses: number;
  recettes: number;
  redeploiements: number;
  /** Recettes induites par l'effet de retour (élasticité emploi), tracées à part. */
  effetRetour: number;
  solde: number;
  /** Trajectoire du solde par année (Md€). */
  trajectoire: { annee: number; solde: number }[];
}

/** Résultat écologique : un total PAR capital, jamais agrégé en un score. */
export interface EcologieResult {
  methodologyVersion: string;
  capitaux: {
    co2: CapitalTotal;
    sols: CapitalTotal;
    biodiversite: CapitalTotal;
    eau: CapitalTotal;
  };
}

export interface CapitalTotal {
  cle: "co2" | "sols" | "biodiversite" | "eau";
  libelle: string;
  unite: string;
  /** Total affiché (chaîne, car certains capitaux sont qualitatifs). */
  display: string;
  /** Total numérique si tous les postes du capital sont quantitatifs. */
  value?: number;
  /** Trajectoire annuelle normalisée [0..1] pour la toile d'araignée (jamais un score global). */
  trajectoire: { annee: number; value: number }[];
}
