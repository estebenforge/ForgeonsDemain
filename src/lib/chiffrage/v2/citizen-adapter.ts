import type { CitizenBudget, CitizenMeasureOverride } from "@/types";
import { macroLegacyToV2 } from "./legacy-adapter";
import { toCanonicalEur } from "./units";
import type {
  BudgetDisplayUnit,
  CitizenMeasureOverrideV2,
  CitizenSimulationOverlayV2,
  MeasureBudgetV2,
} from "./types";

/**
 * Convertit un `CitizenMeasureOverride` (v2 natif ou legacy v1) en `CitizenMeasureOverrideV2`.
 * Ne génère jamais d'ecoScore.
 */
export function normalizeCitizenOverrideV2(
  ov: CitizenMeasureOverride | undefined,
  fallbackUnit: BudgetDisplayUnit = "Md€",
): CitizenMeasureOverrideV2 | undefined {
  if (!ov) return undefined;
  if (ov.v2) return ov.v2;

  const out: CitizenMeasureOverrideV2 = {};
  let hasAny = false;

  if (typeof ov.budgetValue === "number" && Number.isFinite(ov.budgetValue)) {
    hasAny = true;
    if (ov.budgetValue === 0) {
      out.budget = { status: "sans_impact_budgetaire" };
    } else {
      out.budget = {
        status: "chiffre",
        kind: ov.budgetValue > 0 ? "recette" : "depense",
        amountEur: toCanonicalEur(Math.abs(ov.budgetValue), fallbackUnit),
        displayUnit: fallbackUnit,
        horizon: "annuel",
      };
    }
  }

  const phys: CitizenMeasureOverrideV2["physical"] = {};
  if (typeof ov.co2Value === "number" && Number.isFinite(ov.co2Value)) {
    phys.co2TonnesPerYear = ov.co2Value;
    hasAny = true;
  }
  if (typeof ov.solsValue === "number" && Number.isFinite(ov.solsValue)) {
    // Ancien champ en m² -> ha si présent uniquement en legacy
    phys.solsHectares = ov.solsValue;
    hasAny = true;
  }
  if (typeof ov.eauValue === "number" && Number.isFinite(ov.eauValue)) {
    phys.eauMillionM3PerYear = ov.eauValue;
    hasAny = true;
  }
  if (Object.keys(phys).length > 0) {
    out.physical = phys;
  }

  return hasAny ? out : undefined;
}

/**
 * Convertit un `CitizenBudget` persisté en `CitizenSimulationOverlayV2` déterministe.
 */
export function citizenBudgetToOverlayV2(
  cb: CitizenBudget,
  fallbackUnit: BudgetDisplayUnit = "Md€",
): CitizenSimulationOverlayV2 {
  const unit = cb.macro?.unite ?? fallbackUnit;
  const overrides: Record<string, CitizenMeasureOverrideV2> = {};

  for (const [measureId, rawOv] of Object.entries(cb.overrides)) {
    const normalized = normalizeCitizenOverrideV2(rawOv, unit);
    if (normalized) {
      overrides[measureId] = normalized;
    }
  }

  return {
    macro: macroLegacyToV2(cb.macro),
    overrides,
  };
}

/**
 * Retourne l'impact budgétaire annuel signé en euros canoniques d'une mesure
 * (pour tri/comparaison mesure par mesure).
 * - `non_chiffre` -> `undefined` (jamais 0 silencieux)
 * - `sans_impact_budgetaire` ou `redeploiement` -> `0`
 * - `depense` -> négatif, `recette` -> positif
 */
export function budgetAnnualizedSignedEur(
  budget: MeasureBudgetV2,
  mandatYears = 5,
): number | undefined {
  if (budget.status === "non_chiffre") return undefined;
  if (budget.status === "sans_impact_budgetaire") return 0;
  if (budget.kind === "redeploiement") return 0;

  const annualized =
    budget.horizon === "annuel"
      ? budget.amountEur
      : Math.round(budget.amountEur / mandatYears);

  return budget.kind === "recette" ? annualized : -annualized;
}
