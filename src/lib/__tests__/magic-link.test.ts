import { describe, expect, it } from "vitest";
import {
  buildMagicLinkUrl,
  consumeMagicLinkAndGetUser,
  createRawMagicToken,
  hashMagicToken,
} from "@/lib/auth/magic-link";
import { getStore } from "@/lib/db";

describe("Magic Link email auth", () => {
  it("hache le jeton en SHA-256 et construit une URL de vérification propre", () => {
    const raw = createRawMagicToken();
    expect(raw.length).toBeGreaterThanOrEqual(32);
    const hash = hashMagicToken(raw);
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).not.toBe(raw);

    const url = buildMagicLinkUrl("https://forgeonsdemain.inter-sign.com/", {
      email: "  Alice@Exemple.FR ",
      token: raw,
      next: "/organisations",
    });
    expect(url).toContain("https://forgeonsdemain.inter-sign.com/connexion/verifier?");
    expect(url).toContain("email=alice%40exemple.fr");
    expect(url).toContain("next=%2Forganisations");
  });

  it("consomme un jeton valide une seule fois et crée l'utilisateur", async () => {
    const store = getStore();
    const email = `pilote-${Date.now()}@exemple.fr`;
    const raw = createRawMagicToken();
    const hash = hashMagicToken(raw);
    await store.createVerificationToken(email, hash, new Date(Date.now() + 60_000));

    // Mauvais email refusé
    const wrongEmail = await consumeMagicLinkAndGetUser({
      email: "autre@exemple.fr",
      token: raw,
    });
    expect(wrongEmail).toBeNull();

    // Bon email + bon jeton → utilisateur créé et connecté
    const user = await consumeMagicLinkAndGetUser({ email, token: raw });
    expect(user).not.toBeNull();
    expect(user?.email).toBe(email);

    // Rejeu du même jeton refusé (usage unique)
    const replay = await consumeMagicLinkAndGetUser({ email, token: raw });
    expect(replay).toBeNull();
  });

  it("refuse un jeton expiré", async () => {
    const store = getStore();
    const email = `expire-${Date.now()}@exemple.fr`;
    const raw = createRawMagicToken();
    const hash = hashMagicToken(raw);
    await store.createVerificationToken(email, hash, new Date(Date.now() - 1000));

    const user = await consumeMagicLinkAndGetUser({ email, token: raw });
    expect(user).toBeNull();
  });
});
