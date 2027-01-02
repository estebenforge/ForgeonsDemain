import { z } from "zod";

/**
 * Valide qu'une URL utilise strictement le protocole http: ou https:.
 * Retourne l'URL normalisée ou `undefined` si invalide (bloque javascript:, data:, blob:, etc.).
 */
export function safeHttpUrl(raw: string | null | undefined): string | undefined {
  if (!raw) return undefined;
  const trimmed = raw.trim();
  if (!trimmed) return undefined;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
      return undefined;
    }
    return parsed.toString();
  } catch {
    return undefined;
  }
}

export const httpUrlSchema = z
  .string()
  .trim()
  .max(2048)
  .refine((u) => safeHttpUrl(u) !== undefined, {
    message: "URL invalide (seuls http:// et https:// sont autorisés).",
  });

export const sourceSchema = z.object({
  label: z.string().trim().min(1).max(300),
  url: httpUrlSchema.optional(),
});

export const visibilitySchema = z.enum(["prive", "public"]);

export const voteValueSchema = z.enum(["oui", "non"]);

export const roleSchema = z.enum([
  "proprietaire",
  "collaborateur",
  "gestionnaire_budget",
  "referent",
  "moderateur",
  "contributeur",
  "auditeur",
]);

export const measureStatusSchema = z.enum([
  "idee",
  "redaction",
  "a_chiffrer",
  "relecture",
  "validee",
]);

export const programPatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  resume: z.string().trim().max(4000).optional(),
  visibility: visibilitySchema.optional(),
});

export const governanceSchema = z.object({
  voteMode: z.enum(["COUNT", "PERCENT"]),
  voteThresholdCount: z.number().int().min(1).max(10000),
  voteThresholdPercent: z.number().int().min(1).max(100),
  voteMinVoters: z.number().int().min(1).max(10000).nullable().optional(),
  voteDurationDays: z.number().int().min(1).max(365).nullable().optional(),
  propositionsPolicy: z.enum(["membres_uniquement", "ouvert_a_tous"]),
});

export const organizationCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(2000).optional(),
  websiteUrl: httpUrlSchema.optional(),
});

export const invitationCreateSchema = z.object({
  programId: z.string().min(1).max(128),
  role: z.enum([
    "collaborateur",
    "gestionnaire_budget",
    "referent",
    "moderateur",
    "contributeur",
  ]),
  scopedBlocIds: z.array(z.string().min(1).max(128)).max(50).default([]),
  expiresInDays: z.number().int().min(1).max(90).default(7),
  maxUses: z.number().int().min(1).max(500).nullable().optional(),
});

export const threadCreateSchema = z.object({
  programId: z.string().min(1).max(128),
  title: z.string().trim().min(3).max(200),
  body: z.string().trim().min(3).max(10000),
  scope: z.enum(["interne", "public"]).default("interne"),
  targetType: z
    .enum(["bloc", "chapter", "intention", "measure", "proposition"])
    .nullable()
    .optional(),
  targetId: z.string().min(1).max(128).nullable().optional(),
});

export const commentCreateSchema = z.object({
  threadId: z.string().min(1).max(128),
  parentId: z.string().min(1).max(128).nullable().optional(),
  body: z.string().trim().min(1).max(6000),
});

export const versionCommitSchema = z.object({
  programId: z.string().min(1).max(128),
  slug: z.string().min(1).max(200),
  increment: z.number().finite().positive().max(100),
  message: z.string().trim().max(1000).optional(),
});

export const citizenBudgetCreateSchema = z.object({
  programId: z.string().min(1).max(128),
  programSlug: z.string().min(1).max(200),
  title: z.string().trim().min(1).max(200),
  description: z.string().trim().max(2000).optional(),
});

const capitalValueSchema = z.object({
  display: z.string().trim().max(120),
  value: z.number().finite().optional(),
  note: z.string().trim().max(500).optional(),
});

const indicativeCostingSchema = z.object({
  budget: capitalValueSchema,
  co2: capitalValueSchema,
  sols: capitalValueSchema,
  biodiversite: capitalValueSchema,
  eau: capitalValueSchema,
});

export const propositionPayloadInputSchema = z.discriminatedUnion("kind", [
  z.object({
    kind: z.literal("nouvelle-mesure"),
    intentionId: z.string().trim().min(1).max(128),
    suggestKey: z.boolean().optional(),
    measure: z.object({
      title: z.string().trim().min(1, "Titre requis.").max(240),
      body: z.string().trim().max(20000).default(""),
      costing: indicativeCostingSchema.optional(),
    }),
  }),
  z.object({
    kind: z.literal("modifier-mesure"),
    measureId: z.string().trim().min(1).max(128),
    patch: z.object({
      title: z.string().trim().min(1, "Titre requis.").max(240).optional(),
      body: z.string().trim().max(20000).optional(),
      costing: indicativeCostingSchema.optional(),
    }),
  }),
  z.object({
    kind: z.literal("nouvelle-intention"),
    chapterId: z.string().trim().min(1).max(128),
    intention: z.object({
      title: z.string().trim().min(1, "Titre requis.").max(240),
      sens: z.string().trim().max(8000).default(""),
    }),
  }),
  z.object({
    kind: z.literal("modifier-sens"),
    intentionId: z.string().trim().min(1).max(128),
    sens: z.string().trim().min(1, "Texte requis.").max(8000),
  }),
]);

export const propositionCreateInputSchema = z
  .object({
    programId: z.string().trim().min(1).max(128),
    slug: z.string().trim().min(1).max(200),
    kind: z.enum([
      "nouvelle-mesure",
      "modifier-mesure",
      "nouvelle-intention",
      "modifier-sens",
    ]),
    impact: z.string().trim().max(500).optional(),
    sourceThreadId: z.string().trim().min(1).max(128).optional(),
    payload: propositionPayloadInputSchema,
  })
  .refine((v) => v.kind === v.payload.kind, {
    message: "Le type de proposition ne correspond pas à son contenu.",
  });
