import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

/** Génère un jeton de prévisualisation aléatoire cryptographique (URL-safe). */
export function createRawPreviewToken(): string {
  return randomBytes(24).toString("base64url");
}

/** Calcule le hash SHA-256 hexadécimal stocké en base (jamais le jeton en clair). */
export function hashPreviewToken(rawToken: string): string {
  return createHash("sha256").update(rawToken.trim()).digest("hex");
}

/** Vérifie un jeton brut contre son hash stocké en temps constant + expiration. */
export function verifyPreviewTokenHash(
  rawToken: string | null | undefined,
  storedHash: string | null | undefined,
  expiresAt: Date | string | null | undefined,
  now: Date = new Date(),
): boolean {
  if (!rawToken || !storedHash) return false;
  if (expiresAt) {
    const exp = typeof expiresAt === "string" ? new Date(expiresAt) : expiresAt;
    if (!Number.isFinite(exp.getTime()) || exp.getTime() <= now.getTime()) {
      return false;
    }
  }
  const candidate = hashPreviewToken(rawToken);
  const a = Buffer.from(candidate, "hex");
  const b = Buffer.from(storedHash, "hex");
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}
