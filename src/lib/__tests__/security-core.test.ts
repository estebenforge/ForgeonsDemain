import { describe, expect, it } from "vitest";
import {
  assignableRoles,
  canAssignRole,
  canEditBloc,
  canEditBudget,
  canModerateThreads,
  canRemoveMember,
} from "@/lib/permissions";
import { nextVersion, normalizeVersion } from "@/lib/diff";
import {
  governanceSchema,
  programPatchSchema,
  propositionCreateInputSchema,
  safeHttpUrl,
  threadCreateSchema,
  versionCommitSchema,
} from "@/lib/validation";
import { MemoryStore } from "@/lib/db/memory-store";

describe("RBAC permissions (anti-escalade / anti-sabotage)", () => {
  it("empêche un modérateur de rétrograder un collaborateur ou un autre modérateur", () => {
    expect(canAssignRole("moderateur", "collaborateur", "contributeur")).toBe(false);
    expect(canAssignRole("moderateur", "moderateur", "contributeur")).toBe(false);
    expect(canAssignRole("moderateur", "proprietaire", "contributeur")).toBe(false);
    expect(canAssignRole("moderateur", null, "contributeur")).toBe(true);
    expect(canAssignRole("moderateur", "contributeur", "contributeur")).toBe(true);
  });

  it("empêche un collaborateur de rétrograder un pair collaborateur ou un propriétaire", () => {
    expect(canAssignRole("collaborateur", "collaborateur", "contributeur")).toBe(false);
    expect(canAssignRole("collaborateur", "proprietaire", "contributeur")).toBe(false);
    expect(canAssignRole("collaborateur", "moderateur", "contributeur")).toBe(true);
    expect(canAssignRole("collaborateur", null, "collaborateur")).toBe(true);
  });

  it("autorise uniquement le propriétaire à nommer un propriétaire", () => {
    expect(assignableRoles("collaborateur")).not.toContain("proprietaire");
    expect(assignableRoles("proprietaire")).toContain("proprietaire");
    expect(canRemoveMember("collaborateur", "collaborateur")).toBe(false);
    expect(canRemoveMember("moderateur", "collaborateur")).toBe(false);
    expect(canRemoveMember("moderateur", "contributeur")).toBe(true);
  });

  it("limite strictement un référent aux blocs qui lui sont assignés", () => {
    expect(canEditBloc("referent", ["b-1"], "b-1")).toBe(true);
    expect(canEditBloc("referent", ["b-1"], "b-2")).toBe(false);
    expect(canEditBloc("collaborateur", [], "b-2")).toBe(true);
    expect(canEditBloc("moderateur", ["b-1"], "b-1")).toBe(false);
    expect(canAssignRole("moderateur", "referent", "contributeur")).toBe(false);
    expect(canModerateThreads("referent")).toBe(true);
    expect(canModerateThreads("contributeur")).toBe(false);
  });

  it("donne au gestionnaire budget le droit sur le budget uniquement (sans texte ni modération)", () => {
    expect(canEditBudget("proprietaire")).toBe(true);
    expect(canEditBudget("collaborateur")).toBe(true);
    expect(canEditBudget("gestionnaire_budget")).toBe(true);
    expect(canEditBudget("referent")).toBe(false);
    expect(canEditBudget("moderateur")).toBe(false);
    expect(canEditBudget("contributeur")).toBe(false);
    expect(canEditBudget(null)).toBe(false);

    expect(canEditBloc("gestionnaire_budget", ["b-1"], "b-1")).toBe(false);
    expect(canModerateThreads("gestionnaire_budget")).toBe(false);
    expect(assignableRoles("gestionnaire_budget")).toEqual([]);
    expect(assignableRoles("proprietaire")).toContain("gestionnaire_budget");
    expect(assignableRoles("collaborateur")).toContain("gestionnaire_budget");
    expect(assignableRoles("moderateur")).not.toContain("gestionnaire_budget");
    expect(canAssignRole("moderateur", "gestionnaire_budget", "contributeur")).toBe(false);
    expect(canAssignRole("collaborateur", "gestionnaire_budget", "referent")).toBe(true);
  });
});

describe("Versioning (correction bug vv0.7 / nextVersion)", () => {
  it("normalise les anciens préfixes v et incrémente proprement sans NaN", () => {
    expect(normalizeVersion("v0.7")).toBe("0.7");
    expect(normalizeVersion("vv1.2")).toBe("1.2");
    expect(nextVersion("v0.7", 0.01)).toBe("0.71");
    expect(nextVersion("v1.2", 0.1)).toBe("1.3");
    expect(nextVersion("1.9", 0.1)).toBe("2.0");
  });

  it("rejette les incréments négatifs, nuls ou NaN", () => {
    expect(() => nextVersion("1.0", 0)).toThrow();
    expect(() => nextVersion("1.0", -0.1)).toThrow();
    expect(() => nextVersion("1.0", Number.NaN)).toThrow();
  });
});

describe("Validation URL et schémas Zod", () => {
  it("autorise uniquement http:// et https:// et bloque javascript:/data:", () => {
    expect(safeHttpUrl("https://www.insee.fr/fr/accueil")).toBe(
      "https://www.insee.fr/fr/accueil",
    );
    expect(safeHttpUrl("http://example.org")).toBe("http://example.org/");
    expect(safeHttpUrl("javascript:alert(1)")).toBeUndefined();
    expect(safeHttpUrl("data:text/html,<script>alert(1)</script>")).toBeUndefined();
    expect(safeHttpUrl("not a url")).toBeUndefined();
  });

  it("valide strictement programPatchSchema et versionCommitSchema", () => {
    expect(programPatchSchema.safeParse({ visibility: "public" }).success).toBe(true);
    expect(programPatchSchema.safeParse({ visibility: "secret" }).success).toBe(false);
    expect(
      versionCommitSchema.safeParse({
        programId: "p-1",
        slug: "test",
        increment: -1,
      }).success,
    ).toBe(false);
    expect(
      versionCommitSchema.safeParse({
        programId: "p-1",
        slug: "test",
        increment: 0.1,
      }).success,
    ).toBe(true);

    expect(
      governanceSchema.safeParse({
        voteMode: "PERCENT",
        voteThresholdCount: 10,
        voteThresholdPercent: 120,
        propositionsPolicy: "membres_uniquement",
      }).success,
    ).toBe(false);

    expect(
      threadCreateSchema.safeParse({
        programId: "p-1",
        title: "Débat énergie",
        body: "Quelle trajectoire 2030 ?",
        scope: "interne",
      }).success,
    ).toBe(true);
  });

  it("élimine les champs cachés dans propositionCreateInputSchema et vérifie kind === payload.kind", () => {
    const mismatch = propositionCreateInputSchema.safeParse({
      programId: "p-1",
      slug: "prog",
      kind: "nouvelle-mesure",
      payload: {
        kind: "modifier-sens",
        intentionId: "i-1",
        sens: "Nouveau sens",
      },
    });
    expect(mismatch.success).toBe(false);

    const parsed = propositionCreateInputSchema.safeParse({
      programId: "p-1",
      slug: "prog",
      kind: "modifier-mesure",
      payload: {
        kind: "modifier-mesure",
        measureId: "m-1",
        patch: {
          title: "Titre légitime",
          stars: 9999,
          status: "validee",
          budgetV2: { status: "chiffre", kind: "recette", amountEur: 1e12 },
        },
      },
    });
    expect(parsed.success).toBe(true);
    if (parsed.success && parsed.data.payload.kind === "modifier-mesure") {
      expect(parsed.data.payload.patch).toEqual({ title: "Titre légitime" });
      expect("stars" in parsed.data.payload.patch).toBe(false);
      expect("budgetV2" in parsed.data.payload.patch).toBe(false);
      expect("status" in parsed.data.payload.patch).toBe(false);
    }
  });
});

describe("Anti-IDOR modération & anti double-adoption (DataStore)", () => {
  it("empêche de modérer un commentaire d'un autre fil (anti-IDOR)", async () => {
    const store = new MemoryStore();
    const t1 = await store.createThread({
      programId: "p-france-sociale",
      authorId: "u-claire",
      title: "Fil A",
      body: "Contenu A",
      scope: "public",
    });
    const t2 = await store.createThread({
      programId: "p-transition",
      authorId: "u-claire",
      title: "Fil B",
      body: "Contenu B",
      scope: "public",
    });
    const commentInT2 = await store.createComment({
      threadId: t2.id,
      authorId: "u-claire",
      body: "Commentaire protégé dans B",
    });

    // Tentative de modération du commentaire de t2 en passant t1.id → doit être ignorée
    await store.moderateComment(t1.id, commentInT2.id, true);
    const afterCross = await store.listComments(t2.id);
    expect(afterCross.find((c) => c.id === commentInT2.id)?.isModerated).toBe(false);

    // Modération légitime avec t2.id → fonctionne
    await store.moderateComment(t2.id, commentInT2.id, true);
    const afterLegit = await store.listComments(t2.id);
    expect(afterLegit.find((c) => c.id === commentInT2.id)?.isModerated).toBe(true);
  });

  it("n'autorise la transition d'adoption qu'une seule fois (anti double-adoption)", async () => {
    const store = new MemoryStore();
    const prop = await store.createProposition({
      id: "prop-race-test",
      programId: "p-france-sociale",
      kind: "modifier-sens",
      targetLabel: "Test race",
      authorId: "u-claire",
      state: "proposee",
      createdLabel: "à l'instant",
    });

    const first = await store.tryTransitionPropositionState(
      prop.id,
      ["proposee", "en-revue", "en-vote"],
      "acceptee",
    );
    const second = await store.tryTransitionPropositionState(
      prop.id,
      ["proposee", "en-revue", "en-vote"],
      "acceptee",
    );
    expect(first).toBe(true);
    expect(second).toBe(false);
  });

  it("permet de modifier son nom d'affichage et d'effacer/anonymiser son compte (RGPD)", async () => {
    const store = new MemoryStore();
    const created = await store.upsertEmailUser("rgpd-test@example.fr");
    expect(created.name).toBe("rgpd-test");

    const renamed = await store.updateUserName(created.id, "Esteben");
    expect(renamed?.name).toBe("Esteben");

    const res = await store.deleteUserAccount(created.id);
    expect(["deleted", "anonymized"]).toContain(res.mode);
    const after = await store.getUser(created.id);
    expect(after?.name).toBe("Compte supprimé");
    expect(after?.email).toContain("@anonymized.invalid");
  });
});
