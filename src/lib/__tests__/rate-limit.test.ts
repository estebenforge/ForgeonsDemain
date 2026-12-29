import { beforeEach, describe, expect, it } from "vitest";
import { checkRateLimit, resetRateLimits } from "../rate-limit";

describe("Anti-spam rate limiter (fenêtre glissante)", () => {
  beforeEach(() => resetRateLimits());

  it("autorise jusqu'au quota puis bloque avec retryAfterSeconds", () => {
    const t0 = 1_000_000;
    expect(checkRateLimit("prop:u1", 2, 60_000, t0).allowed).toBe(true);
    expect(checkRateLimit("prop:u1", 2, 60_000, t0 + 1000).allowed).toBe(true);
    const blocked = checkRateLimit("prop:u1", 2, 60_000, t0 + 2000);
    expect(blocked.allowed).toBe(false);
    expect(blocked.retryAfterSeconds).toBeGreaterThan(0);

    // Après expiration de la fenêtre, autorisé à nouveau
    expect(checkRateLimit("prop:u1", 2, 60_000, t0 + 61_000).allowed).toBe(true);
  });
});
