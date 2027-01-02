"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAuth } from "@/lib/auth/guards";
import { generateApiToken } from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import type { ApiTokenRecord } from "@/lib/db/types";
import { ANTI_SPAM_QUOTAS, checkRateLimit } from "@/lib/rate-limit";

const MAX_ACTIVE_API_TOKENS_PER_USER = 20;

const createSchema = z.object({
  name: z.string().trim().min(2, "Donnez un nom (2 caractères minimum).").max(80),
  expiresInDays: z.number().int().min(1).max(365).nullable().optional(),
});

export async function createApiTokenAction(input: {
  name: string;
  expiresInDays?: number | null;
}): Promise<
  | { ok: true; rawToken: string; record: ApiTokenRecord }
  | { ok: false; error: string }
> {
  const userId = await requireAuth();
  const rl = checkRateLimit(
    `api-token-create:${userId}`,
    ANTI_SPAM_QUOTAS.apiTokenCreate.max,
    ANTI_SPAM_QUOTAS.apiTokenCreate.windowMs,
  );
  if (!rl.allowed) {
    return {
      ok: false,
      error: `Limite atteinte (${ANTI_SPAM_QUOTAS.apiTokenCreate.max} clés/heure). Réessayez dans ${Math.ceil(rl.retryAfterSeconds / 60)} min.`,
    };
  }

  const parsed = createSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Paramètres invalides.",
    };
  }

  const store = getStore();
  const existing = await store.listApiTokens(userId);
  const activeCount = existing.filter((t) => !t.revokedAt).length;
  if (activeCount >= MAX_ACTIVE_API_TOKENS_PER_USER) {
    return {
      ok: false,
      error: `Vous avez atteint la limite de ${MAX_ACTIVE_API_TOKENS_PER_USER} clés API actives. Révoquez-en une avant d'en créer une nouvelle.`,
    };
  }

  const { rawToken, prefix, tokenHash } = generateApiToken();
  const expiresAt = parsed.data.expiresInDays
    ? new Date(Date.now() + parsed.data.expiresInDays * 24 * 60 * 60 * 1000)
    : null;

  const record = await store.createApiToken({
    userId,
    name: parsed.data.name,
    prefix,
    tokenHash,
    expiresAt,
  });

  revalidatePath("/parametres/api");
  return { ok: true, rawToken, record };
}

export async function revokeApiTokenAction(tokenId: string): Promise<void> {
  const userId = await requireAuth();
  if (!tokenId || tokenId.length > 128) return;
  await getStore().revokeApiToken(tokenId, userId);
  revalidatePath("/parametres/api");
}
