import { describe, expect, it } from "vitest";
import {
  createRawPreviewToken,
  hashPreviewToken,
  verifyPreviewTokenHash,
} from "@/lib/preview-token";
import { exportProgramToJson, exportProgramToMarkdown } from "@/lib/export";
import { MemoryStore } from "@/lib/db/memory-store";
import type { Program } from "@/types";

const SAMPLE_PROGRAM: Program = {
  id: "prog-s4-test",
  slug: "programme-test-s4",
  title: "Programme Pilote",
  ownerId: "u-claire",
  visibility: "public",
  version: "v0.7",
  avantPropos: "Notre cap pour les 5 prochaines années.",
  resume: "Résumé test.",
  stars: 3,
  forks: 1,
  blocs: [
    {
      id: "b1",
      title: "Écologie & Énergie",
      chapters: [
        {
          id: "c1",
          title: "Logement",
          intentions: [
            {
              id: "i1",
              title: "Rénover massivement",
              sens: "Baisser les factures et les émissions.",
              keyMeasureId: "m1",
              measures: [
                {
                  id: "m1",
                  title: "Rénovation thermique globale",
                  body: "Aide majorée aux ménages modestes.",
                  stars: 5,
                  costing: {
                    budget: { display: "—" },
                    co2: { display: "—" },
                    sols: { display: "—" },
                    biodiversite: { display: "—" },
                    eau: { display: "—" },
                  },
                  budgetV2: {
                    status: "chiffre",
                    kind: "depense",
                    amountEur: 2_000_000_000,
                    displayUnit: "Md€",
                    horizon: "annuel",
                  },
                  ecologieV2: {
                    axes: {
                      climat_attenuation: {
                        state: "favorable",
                        justification: "Réduction directe des GES résidentiels.",
                      },
                    },
                    physical: { co2TonnesPerYear: -1_500_000 },
                  },
                  smart: {
                    indicateur: "Logements rénovés BBC",
                    valeurCible: "500 000 / an",
                    echeance: "2030",
                  },
                },
                {
                  id: "m2",
                  title: "Mesure non encore chiffrée",
                  body: "En cours d'instruction.",
                  stars: 0,
                  costing: {
                    budget: { display: "—" },
                    co2: { display: "—" },
                    sols: { display: "—" },
                    biodiversite: { display: "—" },
                    eau: { display: "—" },
                  },
                  budgetV2: { status: "non_chiffre" },
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

describe("Sprint 4 — Jeton de prévisualisation sous embargo (SHA-256)", () => {
  it("valide le jeton exact avant expiration et rejette les jetons invalides ou expirés", () => {
    const raw = createRawPreviewToken();
    expect(raw.length).toBeGreaterThanOrEqual(24);
    const hash = hashPreviewToken(raw);
    expect(hash).toHaveLength(64);
    expect(hash).not.toBe(raw);

    const future = new Date(Date.now() + 60_000);
    const past = new Date(Date.now() - 60_000);

    expect(verifyPreviewTokenHash(raw, hash, future)).toBe(true);
    expect(verifyPreviewTokenHash(`${raw}x`, hash, future)).toBe(false);
    expect(verifyPreviewTokenHash(raw, hash, past)).toBe(false);
    expect(verifyPreviewTokenHash("", hash, future)).toBe(false);
  });
});

describe("Sprint 4 — Exports Markdown & JSON v2", () => {
  it("génère un Markdown structuré sans bug vv0.7 ni ecoScore et avec couverture explicite", () => {
    const md = exportProgramToMarkdown(SAMPLE_PROGRAM, {
      exportedAt: new Date("2026-12-18T12:00:00Z"),
    });
    expect(md).toContain("# Programme Pilote");
    expect(md).toContain("`v0.7`");
    expect(md).not.toContain("vv0.7");
    expect(md).toContain("1 / 2 mesures budgétaires chiffrées");
    expect(md).toContain("Budget Vert (6 axes / 9 limites planétaires");
    expect(md).toContain("★ Rénovation thermique globale");
    expect(md).toContain("Non chiffré");
    expect(md).not.toMatch(/ecoScore/i);
  });

  it("génère un JSON autonome avec chiffrageV2 normalisé", () => {
    const json = exportProgramToJson(SAMPLE_PROGRAM);
    expect(json.schema).toBe("forgeons-demain/program-export/v2");
    expect(json.program.version).toBe("0.7");
    expect(json.chiffrageV2.budget.coverage.estimatedCount).toBe(1);
    expect(json.chiffrageV2.budget.coverage.unestimatedCount).toBe(1);
    expect(json.chiffrageV2.empreinte.axes.climat_attenuation.buckets.favorable.measureCount).toBe(1);
    expect("ecoScore" in json.chiffrageV2.empreinte).toBe(false);
  });
});

describe("Sprint 4 — Persistance MemoryStore (étoiles, embargo, Premiers jours, attestations)", () => {
  it("gère toggleStar, previewToken, savePremiersJours et upsert/deleteAttestation", async () => {
    const store = new MemoryStore();
    const programs = await store.listPrograms();
    const prog = programs[0];
    expect(prog).toBeDefined();

    // Preview token
    const { token } = await store.generatePreviewToken(prog.id, 24);
    expect(await store.verifyPreviewToken(prog.id, token)).toBe(true);
    await store.revokePreviewToken(prog.id);
    expect(await store.verifyPreviewToken(prog.id, token)).toBe(false);

    // Toggle star (on / off)
    const before = prog.stars;
    const on = await store.toggleStar("u-test-s4", "program", prog.id);
    expect(on.starred).toBe(true);
    expect(on.count).toBe(before + 1);
    const off = await store.toggleStar("u-test-s4", "program", prog.id);
    expect(off.starred).toBe(false);
    expect(off.count).toBe(before);

    // Attestation upsert + delete
    const att = await store.upsertAttestation({
      programId: prog.id,
      auditorId: "u-claire",
      targetType: "program",
      targetId: prog.id,
      aspect: "budget",
      stance: "atteste",
      rationale: "Hypothèses vérifiées sur la base du PLF 2026.",
    });
    expect(att.stance).toBe("atteste");
    const list = await store.listAttestations(prog.id);
    expect(list.some((x) => x.id === att.id)).toBe(true);
    await store.deleteAttestation(prog.id, att.id, "u-claire");
    const afterDel = await store.listAttestations(prog.id);
    expect(afterDel.some((x) => x.id === att.id)).toBe(false);
  });
});
