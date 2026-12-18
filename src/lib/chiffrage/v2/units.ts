import type { BudgetDisplayUnit } from "./types";

export const UNIT_MULTIPLIERS: Record<BudgetDisplayUnit, number> = {
  "€": 1,
  "k€": 1_000,
  "M€": 1_000_000,
  "Md€": 1_000_000_000,
};

/**
 * Convertit un montant saisi dans une unité (`k€`, `M€`, `Md€`, `€`) en entier
 * canonique en euros (`SafeInteger >= 0`). Rejette NaN, Infinity et les négatifs.
 */
export function toCanonicalEur(
  amountInUnit: number,
  unit: BudgetDisplayUnit,
): number {
  if (!Number.isFinite(amountInUnit) || amountInUnit < 0) {
    throw new Error("Le montant budgétaire doit être un nombre fini positif ou nul.");
  }
  const raw = Math.round(amountInUnit * UNIT_MULTIPLIERS[unit]);
  if (!Number.isSafeInteger(raw)) {
    throw new Error("Montant budgétaire hors bornes sûres.");
  }
  return raw;
}

export function fromCanonicalEur(
  amountEur: number,
  unit: BudgetDisplayUnit,
): number {
  return amountEur / UNIT_MULTIPLIERS[unit];
}

/** Choisit automatiquement l'unité la plus lisible pour un montant en euros. */
export function pickBestUnit(amountEur: number): BudgetDisplayUnit {
  const abs = Math.abs(amountEur);
  if (abs >= 1_000_000_000) return "Md€";
  if (abs >= 1_000_000) return "M€";
  if (abs >= 1_000) return "k€";
  return "€";
}

export function formatEur(
  amountEur: number,
  preferredUnit?: BudgetDisplayUnit,
): string {
  const unit = preferredUnit ?? pickBestUnit(amountEur);
  const val = fromCanonicalEur(amountEur, unit);
  const abs = Math.abs(val);
  const maxFrac = unit === "€" ? 0 : abs >= 100 ? 0 : abs >= 10 ? 1 : 2;
  const num = val.toLocaleString("fr-FR", { maximumFractionDigits: maxFrac });
  return `${num} ${unit}`;
}

export function formatSignedEur(
  amountEur: number,
  preferredUnit?: BudgetDisplayUnit,
): string {
  if (amountEur === 0) return `0 ${preferredUnit ?? "€"}`;
  const sign = amountEur > 0 ? "+ " : "− ";
  return `${sign}${formatEur(Math.abs(amountEur), preferredUnit)}`;
}

export function formatCo2Tonnes(tonnesPerYear: number): string {
  const abs = Math.abs(tonnesPerYear);
  const sign = tonnesPerYear > 0 ? "+ " : tonnesPerYear < 0 ? "− " : "";
  if (abs >= 1_000_000) {
    return `${sign}${(abs / 1_000_000).toLocaleString("fr-FR", { maximumFractionDigits: 2 })} Mt CO₂eq/an`;
  }
  if (abs >= 1_000) {
    return `${sign}${(abs / 1_000).toLocaleString("fr-FR", { maximumFractionDigits: 1 })} kt CO₂eq/an`;
  }
  return `${sign}${abs.toLocaleString("fr-FR", { maximumFractionDigits: 0 })} t CO₂eq/an`;
}

export function formatSolsHa(hectares: number): string {
  const abs = Math.abs(hectares);
  const sign = hectares > 0 ? "+ " : hectares < 0 ? "− " : "";
  return `${sign}${abs.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} ha`;
}

export function formatEauMm3(mm3PerYear: number): string {
  const abs = Math.abs(mm3PerYear);
  const sign = mm3PerYear > 0 ? "+ " : mm3PerYear < 0 ? "− " : "";
  return `${sign}${abs.toLocaleString("fr-FR", { maximumFractionDigits: 2 })} Mm³/an`;
}

export function toDbBudgetUnit(
  unit: BudgetDisplayUnit,
): "EUR" | "KEUR" | "MEUR" | "MDEUR" {
  switch (unit) {
    case "€":
      return "EUR";
    case "k€":
      return "KEUR";
    case "M€":
      return "MEUR";
    case "Md€":
      return "MDEUR";
  }
}

export function fromDbBudgetUnit(
  unit: string | null | undefined,
): BudgetDisplayUnit {
  switch (unit) {
    case "EUR":
      return "€";
    case "KEUR":
      return "k€";
    case "MEUR":
      return "M€";
    case "MDEUR":
      return "Md€";
    default:
      return "M€";
  }
}
