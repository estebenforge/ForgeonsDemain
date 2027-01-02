/**
 * Limitation de débit anti-spam en mémoire (fenêtre glissante par clé).
 * Protège les surfaces publiques (auth magic-link, propositions, débats,
 * commentaires, créations de ressources, API v1) sans dépendance externe
 * (portable VPS mono-instance).
 *
 * Borné en mémoire (`MAX_BUCKETS`) avec purge périodique des seaux expirés
 * pour rester sûr dans un conteneur 384 MiB RAM.
 */

interface BucketEntry {
  timestamps: number[];
  windowMs: number;
}

const MAX_BUCKETS = 10_000;
const PRUNE_EVERY_N_CALLS = 256;

const buckets = new Map<string, BucketEntry>();
let callCount = 0;

function pruneBuckets(now: number): void {
  for (const [k, entry] of buckets) {
    const last = entry.timestamps[entry.timestamps.length - 1] ?? 0;
    if (last + entry.windowMs <= now) {
      buckets.delete(k);
    }
  }
  // Si la table reste saturée (ex. attaque par clés dynamiques), éviction FIFO.
  while (buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value;
    if (oldestKey === undefined) break;
    buckets.delete(oldestKey);
  }
}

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
  callCount += 1;
  if (callCount % PRUNE_EVERY_N_CALLS === 0 || buckets.size >= MAX_BUCKETS) {
    pruneBuckets(now);
  }

  const cutoff = now - windowMs;
  const existing = buckets.get(key);
  const list = (existing?.timestamps ?? []).filter((ts) => ts > cutoff);
  const effectiveWindow = Math.max(windowMs, existing?.windowMs ?? 0);

  if (list.length >= maxRequests) {
    const oldest = list[0] ?? now;
    const retryAfterSeconds = Math.max(1, Math.ceil((oldest + windowMs - now) / 1000));
    buckets.set(key, { timestamps: list, windowMs: effectiveWindow });
    return { allowed: false, remaining: 0, retryAfterSeconds };
  }

  list.push(now);
  buckets.set(key, { timestamps: list, windowMs: effectiveWindow });
  return {
    allowed: true,
    remaining: Math.max(0, maxRequests - list.length),
    retryAfterSeconds: 0,
  };
}

/** Utilitaire pour tests unitaires. */
export function resetRateLimits(): void {
  buckets.clear();
  callCount = 0;
}

export const ANTI_SPAM_QUOTAS = {
  magicLinkEmailCooldown: { max: 1, windowMs: 60 * 1000 }, // 1 / 60 s par email
  magicLinkEmail: { max: 3, windowMs: 15 * 60 * 1000 }, // 3 / 15 min par email
  magicLinkIp: { max: 12, windowMs: 15 * 60 * 1000 }, // 12 / 15 min par IP
  propositionPublic: { max: 5, windowMs: 60 * 60 * 1000 }, // 5 / heure (non-membre)
  propositionMember: { max: 40, windowMs: 60 * 60 * 1000 },
  threadPublic: { max: 6, windowMs: 60 * 60 * 1000 },
  threadMember: { max: 40, windowMs: 60 * 60 * 1000 },
  commentPublic: { max: 25, windowMs: 60 * 60 * 1000 },
  commentMember: { max: 120, windowMs: 60 * 60 * 1000 },
  programCreate: { max: 10, windowMs: 60 * 60 * 1000 }, // 10 / heure par compte
  programFork: { max: 10, windowMs: 60 * 60 * 1000 },
  organizationCreate: { max: 5, windowMs: 60 * 60 * 1000 },
  apiTokenCreate: { max: 10, windowMs: 60 * 60 * 1000 },
} as const;
