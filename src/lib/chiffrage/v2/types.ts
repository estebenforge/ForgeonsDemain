import { z } from "zod";
import { safeHttpUrl } from "@/lib/validation";

export const BUDGET_DISPLAY_UNITS = ["€", "k€", "M€", "Md€"] as const;
export type BudgetDisplayUnit = (typeof BUDGET_DISPLAY_UNITS)[number];

export const BUDGET_KINDS = ["depense", "recette", "redeploiement"] as const;
export type BudgetKind = (typeof BUDGET_KINDS)[number];

export const BUDGET_HORIZONS = ["annuel", "mandat", "ponctuel"] as const;
export type BudgetHorizon = (typeof BUDGET_HORIZONS)[number];

export const MACRO_CHANNELS = [
  "investissement_public",
  "consommation_publique",
  "transferts_modestes",
  "fiscalite_patrimoine",
  "fiscalite_consommation_douanes",
  "fiscalite_production_travail",
  "operation_bilan",
] as const;
export type MacroChannel = (typeof MACRO_CHANNELS)[number];

export const PUBLIC_SPHERES = ["etat", "secu", "collectivites"] as const;
export type PublicSphere = (typeof PUBLIC_SPHERES)[number];

export const RAMP_UP_PROFILES = [
  "immediat",
  "progressif_3ans",
  "progressif_5ans",
  "erosion_assiette",
] as const;
export type RampUpProfile = (typeof RAMP_UP_PROFILES)[number];

export type YearOffset = 1 | 2 | 3 | 4 | 5;

export const BUDGET_VERT_AXES = [
  "climat_attenuation",
  "climat_adaptation",
  "eau",
  "economie_circulaire",
  "pollutions",
  "biodiversite_sols",
] as const;
export type BudgetVertAxisId = (typeof BUDGET_VERT_AXES)[number];

export const BUDGET_VERT_STATES = [
  "favorable",
  "mixte",
  "neutre",
  "defavorable",
  "non_evalue",
] as const;
export type BudgetVertState = (typeof BUDGET_VERT_STATES)[number];

export const MEASURE_RELATION_TYPES = [
  "financee_par",
  "depend_de",
  "en_tension_avec",
] as const;
export type MeasureRelationType = (typeof MEASURE_RELATION_TYPES)[number];

export interface MeasureRelationItem {
  id: string;
  sourceMeasureId: string;
  targetMeasureId: string;
  type: MeasureRelationType;
  note?: string;
}

/** Volet 1 — Chiffrage budgétaire d'une mesure (union discriminée stricte). */
export type MeasureBudgetV2 =
  | { status: "non_chiffre"; note?: string }
  | { status: "sans_impact_budgetaire"; note?: string }
  | {
      status: "chiffre";
      kind: BudgetKind;
      /** Entier >= 0 en euros canoniques (direction portée exclusivement par `kind`). */
      amountEur: number;
      minEur?: number;
      maxEur?: number;
      displayUnit: BudgetDisplayUnit;
      horizon: BudgetHorizon;
      /** Utilisé uniquement si horizon === "ponctuel" (défaut : 1). */
      yearOffset?: YearOffset;
      /** Canal macroéconomique (bouclage v3 : multiplicateurs différenciés). */
      macroChannel?: MacroChannel;
      /** Sphère d'administration publique (État, Sécu, Collectivités). */
      sphere?: PublicSphere;
      /** Profil de montée en charge ou d'érosion d'assiette sur 5 ans. */
      rampUp?: RampUpProfile;
      note?: string;
    };

export interface AxisQualificationV2 {
  state: BudgetVertState;
  justification?: string;
  sourceUrl?: string;
}

/** Volet 2 / Étage 2 — Quantification physique optionnelle sourcée (unités canoniques). */
export interface PhysicalEcologyV2 {
  /** t CO₂eq/an (< 0 évité/séquestré, > 0 émis). */
  co2TonnesPerYear?: number;
  co2SourceUrl?: string;
  /** ha sur le mandat (< 0 renaturé, > 0 artificialisé). */
  solsHectares?: number;
  solsSourceUrl?: string;
  /** Mm³/an (< 0 économisé, > 0 prélevé). */
  eauMillionM3PerYear?: number;
  eauSourceUrl?: string;
}

export interface MeasureEcologyV2 {
  /** Clés absentes = "neutre" par défaut (zéro friction de saisie). */
  axes: Partial<Record<BudgetVertAxisId, AxisQualificationV2>>;
  physical?: PhysicalEcologyV2;
}

export interface MeasureCostingInputV2 {
  measureId: string;
  title: string;
  blocId: string;
  blocTitle: string;
  budget: MeasureBudgetV2;
  ecologie: MeasureEcologyV2;
}

export interface MacroHypothesesV2 {
  depensesReferenceEur: number;
  recettesReferenceEur: number;
  croissancePibAnnuelle: number;
  inflationAnnuelle: number;
  elasticiteEmploi: number;
  effetRetourActif: boolean;
  periodeAnnees: number;
  displayUnit: BudgetDisplayUnit;
}

export interface CitizenMeasureOverrideV2 {
  budget?: MeasureBudgetV2;
  axes?: Partial<Record<BudgetVertAxisId, AxisQualificationV2>>;
  physical?: Partial<PhysicalEcologyV2>;
  rationale?: string;
}

export interface CitizenSimulationOverlayV2 {
  macro?: Partial<MacroHypothesesV2>;
  overrides: Record<string, CitizenMeasureOverrideV2>;
}

// ── Schémas Zod stricts (validation runtime Server Actions / API) ───────────

const optionalHttpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .optional()
  .refine((u) => !u || safeHttpUrl(u) !== undefined, {
    message: "Seules les URL http:// ou https:// sont autorisées.",
  });

const nonNegSafeInt = z
  .number()
  .int()
  .min(0)
  .max(Number.MAX_SAFE_INTEGER);

export const measureBudgetV2Schema = z
  .discriminatedUnion("status", [
    z.object({
      status: z.literal("non_chiffre"),
      note: z.string().trim().max(1000).optional(),
    }),
    z.object({
      status: z.literal("sans_impact_budgetaire"),
      note: z.string().trim().max(1000).optional(),
    }),
    z.object({
      status: z.literal("chiffre"),
      kind: z.enum(BUDGET_KINDS),
      amountEur: nonNegSafeInt,
      minEur: nonNegSafeInt.optional(),
      maxEur: nonNegSafeInt.optional(),
      displayUnit: z.enum(BUDGET_DISPLAY_UNITS),
      horizon: z.enum(BUDGET_HORIZONS),
      yearOffset: z.union([
        z.literal(1),
        z.literal(2),
        z.literal(3),
        z.literal(4),
        z.literal(5),
      ]).optional(),
      macroChannel: z.enum(MACRO_CHANNELS).optional(),
      sphere: z.enum(PUBLIC_SPHERES).optional(),
      rampUp: z.enum(RAMP_UP_PROFILES).optional(),
      note: z.string().trim().max(1000).optional(),
    }),
  ])
  .superRefine((val, ctx) => {
    if (val.status === "chiffre") {
      if (val.minEur !== undefined && val.minEur > val.amountEur) {
        ctx.addIssue({
          code: "custom",
          message: "minEur doit être inférieur ou égal à amountEur.",
          path: ["minEur"],
        });
      }
      if (val.maxEur !== undefined && val.maxEur < val.amountEur) {
        ctx.addIssue({
          code: "custom",
          message: "maxEur doit être supérieur ou égal à amountEur.",
          path: ["maxEur"],
        });
      }
    }
  });

export const axisQualificationV2Schema = z.object({
  state: z.enum(BUDGET_VERT_STATES),
  justification: z.string().trim().max(1000).optional(),
  sourceUrl: optionalHttpUrlSchema,
});

export const physicalEcologyV2Schema = z.object({
  co2TonnesPerYear: z.number().finite().min(-1e12).max(1e12).optional(),
  co2SourceUrl: optionalHttpUrlSchema,
  solsHectares: z.number().finite().min(-1e9).max(1e9).optional(),
  solsSourceUrl: optionalHttpUrlSchema,
  eauMillionM3PerYear: z.number().finite().min(-1e9).max(1e9).optional(),
  eauSourceUrl: optionalHttpUrlSchema,
});

const partialAxesSchema = z.object({
  climat_attenuation: axisQualificationV2Schema.optional(),
  climat_adaptation: axisQualificationV2Schema.optional(),
  eau: axisQualificationV2Schema.optional(),
  economie_circulaire: axisQualificationV2Schema.optional(),
  pollutions: axisQualificationV2Schema.optional(),
  biodiversite_sols: axisQualificationV2Schema.optional(),
});

export const measureEcologyV2Schema = z.object({
  axes: partialAxesSchema.default({}),
  physical: physicalEcologyV2Schema.optional(),
});

export const citizenMeasureOverrideV2Schema = z.object({
  budget: measureBudgetV2Schema.optional(),
  axes: partialAxesSchema.optional(),
  physical: physicalEcologyV2Schema.optional(),
  rationale: z.string().trim().max(1000).optional(),
});

export const measureRelationCreateSchema = z
  .object({
    sourceMeasureId: z.string().min(1).max(128),
    targetMeasureId: z.string().min(1).max(128),
    type: z.enum(MEASURE_RELATION_TYPES),
    note: z.string().trim().max(500).optional(),
  })
  .refine((d) => d.sourceMeasureId !== d.targetMeasureId, {
    message: "Une mesure ne peut pas être reliée à elle-même.",
  });
