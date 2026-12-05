// Point d'entrée du moteur de chiffrage déterministe.
// € et écologie restent deux sorties séparées, jamais fusionnées.
export { computeBudget } from "./budget";
export { computeEcologie } from "./ecologie";
export { computeMacroBudget, sumMeasures, DEFAULT_MACRO } from "./macro";
export type { MacroBudgetResult, NaiveSums } from "./macro";
export type {
  BudgetResult,
  EcologieResult,
  CapitalTotal,
} from "./types";
