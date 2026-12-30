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
  safeHttpUrl,
  threadCreateSchema,
  versionCommitSchema,
} from "@/lib/validation";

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
});
