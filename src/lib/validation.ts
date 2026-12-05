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
  "moderateur",
  "contributeur",
  "auditeur",
]);

export const programPatchSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  resume: z.string().trim().max(4000).optional(),
  visibility: visibilitySchema.optional(),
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
