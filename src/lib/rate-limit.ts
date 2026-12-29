/**
 * Limitation de débit anti-spam en mémoire (fenêtre glissante par clé).
 * Protège les surfaces publiques (propositions, débats, commentaires) contre
 * le spam et le brigading sans dépendance externe (portable VPS mono-instance).
 */

const buckets = new Map<string, number[]>();

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  maxRequests: number,
  windowMs: number,
  now = Date.now(),
): RateLimitResult {
  const cutoff = now - windowMs;
  const list = (buckets.get(key) ?? []).filter((ts) => ts > cutoff);

  if (list.length >= maxRequests) {
    const oldest = list[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, list);
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  list.push(now);
  buckets.set(key, list);
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - list.length),
    retryAfterSeconds: 0,
  };
}

/** Utilitaire pour tests unitaires. */
export function resetRateLimits(): void {
  buckets.clear();
}

export const ANTI_SPAM_QUOTAS = {
  propositionPublic: { max: 5, windowMs: 60 * 60 * 1000 }, // 5 / heure (non-membre)
  propositionMember: { max: 40, windowMs: 60 * 60 * 1000 },
  threadPublic: { max: 6, windowMs: 60 * 60 * 1000 },
  threadMember: { max: 40, windowMs: 60 * 60 * 1000 },
  commentPublic: { max: 25, windowMs: 60 * 60 * 1000 },
  commentMember: { max: 120, windowMs: 60 * 60 * 1000 },
} as const;
