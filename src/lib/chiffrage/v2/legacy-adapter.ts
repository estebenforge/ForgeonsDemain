import type { MacroBudget, Measure, Program } from "@/types";
import { toCanonicalEur, UNIT_MULTIPLIERS } from "./units";
import type {
  AxisQualificationV2,
  BudgetDisplayUnit,
  BudgetVertAxisId,
  MacroHypothesesV2,
  MeasureBudgetV2,
  MeasureCostingInputV2,
  MeasureEcologyV2,
  PhysicalEcologyV2,
} from "./types";

/**
 * Parseur hérité (lecture seule) pour convertir proprement les anciennes chaînes v1
 * (ex. « − 3,2 Md€/an », « + 12 Md/an », « 0 €/an ») avec le VRAI multiplicateur d'unité
 * (corrige le bug historique de parseCapitalValue).
 */
export function parseLegacyBudgetDisplay(display: string | undefined): MeasureBudgetV2 {
  if (!display) return { status: "non_chiffre" };
  const raw = display.trim();
  if (
    !raw ||
    raw === "—" ||
    /^n\/a$/i.test(raw) ||
    raw === "≈" ||
    /^non\s+chiffr/i.test(raw)
  ) {
    return { status: "non_chiffre" };
  }

  const normalized = raw.replace(/[−–—]/g, "-");
  const match = normalized.match(
    /([+-])?\s*([0-9]+(?:[\s\u00A0\u202F][0-9]{3})*(?:[.,][0-9]+)?)\s*(Md|M|k)?/i,
  );
  if (!match) return { status: "non_chiffre" };

  const sign = match[1] ?? "";
  const num = Number.parseFloat(
    match[2].replace(/[\s\u00A0\u202F]/g, "").replace(",", "."),
  );
  if (!Number.isFinite(num)) return { status: "non_chiffre" };

  if (num === 0) {
    return { status: "sans_impact_budgetaire" };
  }

  const unitToken = (match[3] ?? "").toLowerCase();
  const displayUnit: BudgetDisplayUnit =
    unitToken === "md"
      ? "Md€"
      : unitToken === "m"
        ? "M€"
        : unitToken === "k"
          ? "k€"
          : "€";

  const amountEur = toCanonicalEur(Math.abs(num), displayUnit);
  const kind = sign === "+" ? "recette" : "depense";
  const isMandat = /mandat|5\s*ans|quinquennat/i.test(raw);
  const isPonctuel = /ponctuel|unique/i.test(raw);

  return {
    status: "chiffre",
    kind,
    amountEur,
    displayUnit,
    horizon: isPonctuel ? "ponctuel" : isMandat ? "mandat" : "annuel",
  };
}

function parseLegacyNumberWithUnit(
  display: string | undefined,
  unitMultipliers: Record<string, number>,
): number | undefined {
  if (!display) return undefined;
  const normalized = display.trim().replace(/[−–—]/g, "-");
  const match = normalized.match(
    /([+-])?\s*([0-9]+(?:[\s\u00A0\u202F][0-9]{3})*(?:[.,][0-9]+)?)\s*([a-zA-Zµ²³]+)?/,
  );
  if (!match) return undefined;
  const sign = match[1] === "-" ? -1 : 1;
  const num = Number.parseFloat(
    match[2].replace(/[\s\u00A0\u202F]/g, "").replace(",", "."),
  );
  if (!Number.isFinite(num) || num === 0) return undefined;
  const token = (match[3] ?? "").toLowerCase();
  const mult = unitMultipliers[token] ?? 1;
  return sign * num * mult;
}

/**
 * Convertit l'ancien chiffrage indicatif v1 d'une mesure en structure v2
 * (utilisé uniquement si `measure.ecologieV2` n'est pas encore renseigné).
 */
export function parseLegacyEcology(measure: Measure): MeasureEcologyV2 {
  const axes: Partial<Record<BudgetVertAxisId, AxisQualificationV2>> = {};
  const physical: PhysicalEcologyV2 = {};

  const co2Val = parseLegacyNumberWithUnit(measure.costing?.co2?.display, {
    mt: 1_000_000,
    kt: 1_000,
    t: 1,
  });
  if (co2Val !== undefined) {
    physical.co2TonnesPerYear = co2Val;
    axes.climat_attenuation = {
      state: co2Val < 0 ? "favorable" : "defavorable",
      justification: `Importé du chiffrage indicatif (${measure.costing.co2.display})`,
    };
  }

  const solsVal = parseLegacyNumberWithUnit(measure.costing?.sols?.display, {
    ha: 1,
    m2: 0.0001,
    "m²": 0.0001,
  });
  if (solsVal !== undefined) {
    physical.solsHectares = solsVal;
    axes.biodiversite_sols = {
      state: solsVal < 0 ? "favorable" : "defavorable",
      justification: `Importé du chiffrage indicatif (${measure.costing.sols.display})`,
    };
  } else {
    const bio = measure.costing?.biodiversite?.display?.trim() ?? "";
    if (bio.startsWith("+")) {
      axes.biodiversite_sols = {
        state: "favorable",
        justification: `Importé du chiffrage indicatif (${bio})`,
      };
    } else if (bio.startsWith("-") || bio.startsWith("−")) {
      axes.biodiversite_sols = {
        state: "defavorable",
        justification: `Importé du chiffrage indicatif (${bio})`,
      };
    }
  }

  const eauStr = measure.costing?.eau?.display?.trim() ?? "";
  if (eauStr.startsWith("+")) {
    axes.eau = { state: "favorable", justification: `Importé (${eauStr})` };
  } else if (eauStr.startsWith("-") || eauStr.startsWith("−")) {
    axes.eau = { state: "defavorable", justification: `Importé (${eauStr})` };
  }

  const hasPhysical =
    physical.co2TonnesPerYear !== undefined ||
    physical.solsHectares !== undefined ||
    physical.eauMillionM3PerYear !== undefined;

  return {
    axes,
    ...(hasPhysical ? { physical } : {}),
  };
}

export function measureToCostingInputV2(
  measure: Measure,
  blocId: string,
  blocTitle: string,
): MeasureCostingInputV2 {
  const budget: MeasureBudgetV2 =
    measure.budgetV2 ?? parseLegacyBudgetDisplay(measure.costing?.budget?.display);
  const ecologie: MeasureEcologyV2 =
    measure.ecologieV2 ?? parseLegacyEcology(measure);

  return {
    measureId: measure.id,
    title: measure.title,
    blocId,
    blocTitle,
    budget,
    ecologie,
  };
}

export function programToCostingInputsV2(
  program: Program,
): MeasureCostingInputV2[] {
  const out: MeasureCostingInputV2[] = [];
  for (const b of program.blocs) {
    for (const c of b.chapters) {
      for (const it of c.intentions) {
        for (const m of it.measures) {
          out.push(measureToCostingInputV2(m, b.id, b.title));
        }
      }
    }
  }
  return out;
}

export function macroLegacyToV2(
  macro?: MacroBudget | null,
): Partial<MacroHypothesesV2> | undefined {
  if (!macro) return undefined;
  const mult = UNIT_MULTIPLIERS[macro.unite] ?? 1_000_000_000;
  return {
    depensesReferenceEur: Math.round(macro.depensesReference * mult),
    recettesReferenceEur: Math.round(macro.recettesReference * mult),
    croissancePibAnnuelle: macro.croissance,
    inflationAnnuelle: macro.inflation,
    periodeAnnees: macro.periodeAnnees,
    displayUnit: macro.unite,
  };
}
