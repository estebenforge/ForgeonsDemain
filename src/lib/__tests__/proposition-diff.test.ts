import { describe, expect, it } from "vitest";
import { computePropositionDiff } from "@/lib/proposition-diff";
import { PROGRAMS } from "@/lib/db/seed";

describe("Calcul de diff serveur des propositions (anti-spoofing)", () => {
  const program = PROGRAMS[0];
  const firstBloc = program.blocs[0];
  const firstChapter = firstBloc.chapters[0];
  const firstIntention = firstChapter.intentions[0];
  const firstMeasure = firstIntention.measures[0];

  it("calcule avant/après directement depuis la mesure réelle pour modifier-mesure", () => {
    const diff = computePropositionDiff(program, {
      kind: "modifier-mesure",
      measureId: firstMeasure.id,
      patch: { title: "Nouveau titre proposé" },
    });
    expect(diff.targetLabel).toContain(firstMeasure.title);
    expect(diff.avant).toContain(firstMeasure.title);
    expect(diff.apres).toContain("Nouveau titre proposé");
  });

  it("calcule avant/après depuis l'intention réelle pour modifier-sens", () => {
    const diff = computePropositionDiff(program, {
      kind: "modifier-sens",
      intentionId: firstIntention.id,
      sens: "Nouveau sens politique clarifié.",
    });
    expect(diff.avant).toBe(firstIntention.sens);
    expect(diff.apres).toBe("Nouveau sens politique clarifié.");
  });

  it("lève une erreur si la cible n'appartient pas au programme", () => {
    expect(() =>
      computePropositionDiff(program, {
        kind: "modifier-mesure",
        measureId: "inexistant-id",
        patch: { title: "Piratage" },
      }),
    ).toThrow();
    expect(() =>
      computePropositionDiff(program, {
        kind: "nouvelle-mesure",
        intentionId: "inexistant-intention",
        suggestKey: false,
        measure: {
          id: "m-tmp",
          title: "Mesure orpheline",
          body: "",
          stars: 0,
          costing: firstMeasure.costing,
        },
      }),
    ).toThrow();
    expect(() =>
      computePropositionDiff(program, {
        kind: "nouvelle-intention",
        chapterId: "inexistant-chapter",
        intention: {
          id: "i-tmp",
          title: "Intention orpheline",
          sens: "",
          keyMeasureId: null,
          measures: [],
        },
      }),
    ).toThrow();
  });
});
