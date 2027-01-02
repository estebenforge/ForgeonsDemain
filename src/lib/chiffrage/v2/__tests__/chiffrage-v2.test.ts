import { describe, expect, it } from "vitest";
import { newMeasure } from "@/lib/factories";
import { cloneMeasure } from "@/lib/fork";
import {
  measureToCostingInputV2,
  parseLegacyEcology,
} from "../legacy-adapter";
import {
  applyCitizenOverlayV2,
  axisQualificationV2Schema,
  BUDGET_VERT_AXES,
  computeBudgetV2,
  computeEmpreinteV2,
  computeSimulationDiffV2,
  measureBudgetV2Schema,
  measureRelationCreateSchema,
  parseLegacyBudgetDisplay,
  toCanonicalEur,
  type MeasureCostingInputV2,
} from "@/lib/chiffrage/v2";

function mkMeasure(
  id: string,
  overrides: Partial<MeasureCostingInputV2> = {},
): MeasureCostingInputV2 {
  return {
    measureId: id,
    title: `Mesure ${id}`,
    blocId: "b-1",
    blocTitle: "Bloc 1",
    budget: { status: "non_chiffre" },
    ecologie: { axes: {} },
    ...overrides,
  };
}

describe("Chiffrage v2 — Unités canoniques & parseur legacy", () => {
  it("normalise k€ / M€ / Md€ sans jamais additionner des unités incompatibles", () => {
    const a = toCanonicalEur(3, "M€");
    const b = toCanonicalEur(3, "Md€");
    const c = toCanonicalEur(1.5, "k€");
    expect(a).toBe(3_000_000);
    expect(b).toBe(3_000_000_000);
    expect(c).toBe(1_500);
    expect(a + b).toBe(3_003_000_000);

    expect(() => toCanonicalEur(-5, "M€")).toThrow();
    expect(() => toCanonicalEur(Number.NaN, "M€")).toThrow();
    expect(() => toCanonicalEur(Number.POSITIVE_INFINITY, "Md€")).toThrow();
  });

  it("parse correctement les anciennes chaînes v1 avec leur vrai multiplicateur", () => {
    const m1 = parseLegacyBudgetDisplay("− 500 k€/an");
    const m2 = parseLegacyBudgetDisplay("− 500 Md€/an");
    const m3 = parseLegacyBudgetDisplay("+ 12 Md/an");
    const m4 = parseLegacyBudgetDisplay("0 €/an");
    const m5 = parseLegacyBudgetDisplay("n/a");

    expect(m1).toMatchObject({ status: "chiffre", kind: "depense", amountEur: 500_000, displayUnit: "k€" });
    expect(m2).toMatchObject({ status: "chiffre", kind: "depense", amountEur: 500_000_000_000, displayUnit: "Md€" });
    expect(m3).toMatchObject({ status: "chiffre", kind: "recette", amountEur: 12_000_000_000, displayUnit: "Md€" });
    expect(m4).toEqual({ status: "sans_impact_budgetaire" });
    expect(m5).toEqual({ status: "non_chiffre" });
  });
});

describe("Chiffrage v2 — Budget déterministe", () => {
  it("sépare dépenses, recettes et redéploiements (impact 0 des redéploiements sur le solde)", () => {
    const res = computeBudgetV2([
      mkMeasure("m1", {
        budget: { status: "chiffre", kind: "depense", amountEur: 2_000_000_000, displayUnit: "Md€", horizon: "annuel" },
      }),
      mkMeasure("m2", {
        budget: { status: "chiffre", kind: "recette", amountEur: 3_000_000_000, displayUnit: "Md€", horizon: "annuel" },
      }),
      mkMeasure("m3", {
        budget: { status: "chiffre", kind: "redeploiement", amountEur: 5_000_000_000, displayUnit: "Md€", horizon: "annuel" },
      }),
    ]);

    expect(res.depenses.annualizedAvgEur).toBe(2_000_000_000);
    expect(res.recettes.annualizedAvgEur).toBe(3_000_000_000);
    expect(res.redeploiements.annualizedAvgEur).toBe(5_000_000_000);
    expect(res.measuresNetBalance.annualizedAvgEur).toBe(1_000_000_000);
    expect(res.measuresNetBalance.mandatEur).toBe(5_000_000_000);
  });

  it("calcule exactement les horizons annuel, mandat et ponctuel (yearOffset)", () => {
    const res = computeBudgetV2([
      mkMeasure("ann", {
        budget: { status: "chiffre", kind: "depense", amountEur: 1_000_000_000, displayUnit: "Md€", horizon: "annuel" },
      }),
      mkMeasure("man", {
        budget: { status: "chiffre", kind: "recette", amountEur: 5_000_000_000, displayUnit: "Md€", horizon: "mandat" },
      }),
      mkMeasure("ponc", {
        budget: { status: "chiffre", kind: "depense", amountEur: 1_000_000_000, displayUnit: "Md€", horizon: "ponctuel", yearOffset: 2 },
      }),
    ]);

    expect(res.depenses.mandatEur).toBe(6_000_000_000);
    expect(res.depenses.ponctuelTotalEur).toBe(1_000_000_000);
    expect(res.recettes.mandatEur).toBe(5_000_000_000);
    expect(res.macroProjection.trajectoire[0].ponctuelNetEur).toBe(0);
    expect(res.macroProjection.trajectoire[1].ponctuelNetEur).toBe(-1_000_000_000);
    expect(res.macroProjection.trajectoire[2].ponctuelNetEur).toBe(0);
  });

  it("distingue explicitement non_chiffre (baisse couverture) et sans_impact_budgetaire (réglementaire)", () => {
    const res = computeBudgetV2([
      mkMeasure("m1", {
        budget: { status: "chiffre", kind: "depense", amountEur: 100_000_000, displayUnit: "M€", horizon: "annuel" },
      }),
      mkMeasure("m2", { budget: { status: "non_chiffre" } }),
      mkMeasure("m3", { budget: { status: "sans_impact_budgetaire" } }),
    ]);

    expect(res.coverage.estimatedCount).toBe(1);
    expect(res.coverage.unestimatedCount).toBe(1);
    expect(res.coverage.nonBudgetaryCount).toBe(1);
    expect(res.coverage.coverageRatio).toBe(0.5);
    expect(res.coverage.unestimatedMeasureIds).toEqual(["m2"]);
  });

  it("calcule l'enveloppe d'incertitude min/max (recettesMin - depensesMax) et l'effet de retour opt-in", () => {
    const measures = [
      mkMeasure("dep", {
        budget: {
          status: "chiffre",
          kind: "depense",
          amountEur: 10_000_000_000,
          minEur: 8_000_000_000,
          maxEur: 12_000_000_000,
          displayUnit: "Md€",
          horizon: "annuel",
        },
      }),
      mkMeasure("rec", {
        budget: {
          status: "chiffre",
          kind: "recette",
          amountEur: 10_000_000_000,
          minEur: 9_000_000_000,
          maxEur: 11_000_000_000,
          displayUnit: "Md€",
          horizon: "annuel",
        },
      }),
    ];

    const off = computeBudgetV2(measures, { effetRetourActif: false });
    expect(off.hasUncertaintyRange).toBe(true);
    expect(off.measuresNetBalance.annualizedMinEur).toBe(-3_000_000_000);
    expect(off.measuresNetBalance.annualizedMaxEur).toBe(3_000_000_000);
    expect(off.effetRetour.annualizedEur).toBe(0);

    const on = computeBudgetV2(measures, { effetRetourActif: true, elasticiteEmploi: 0.3 });
    expect(on.effetRetour.actif).toBe(true);
    expect(on.effetRetour.annualizedEur).toBe(1_200_000_000);
    expect(on.recettes.annualizedAvgEur).toBe(10_000_000_000);
  });
});

describe("Chiffrage v2 — Empreinte Budget Vert 6 axes (zéro compensation, zéro ecoScore)", () => {
  it("ne soustrait jamais défavorable de favorable sur un même axe et n'expose aucun ecoScore", () => {
    const res = computeEmpreinteV2([
      mkMeasure("fav", {
        budget: { status: "chiffre", kind: "depense", amountEur: 2_000_000_000, displayUnit: "Md€", horizon: "annuel" },
        ecologie: { axes: { climat_attenuation: { state: "favorable" } } },
      }),
      mkMeasure("def", {
        budget: { status: "chiffre", kind: "depense", amountEur: 2_000_000_000, displayUnit: "Md€", horizon: "annuel" },
        ecologie: { axes: { climat_attenuation: { state: "defavorable" } } },
      }),
    ]);

    const climat = res.axes.climat_attenuation;
    expect(climat.buckets.favorable.mandatDepensesEur).toBe(10_000_000_000);
    expect(climat.buckets.favorable.measureCount).toBe(1);
    expect(climat.buckets.defavorable.mandatDepensesEur).toBe(10_000_000_000);
    expect(climat.buckets.defavorable.measureCount).toBe(1);
    expect("ecoScore" in res).toBe(false);
    expect("score" in res).toBe(false);
  });

  it("n'effectue aucune compensation entre axes (ex. parc PV au sol : fav. climat ET défav. sols)", () => {
    const res = computeEmpreinteV2([
      mkMeasure("pv", {
        budget: { status: "chiffre", kind: "depense", amountEur: 500_000_000, displayUnit: "M€", horizon: "mandat" },
        ecologie: {
          axes: {
            climat_attenuation: { state: "favorable" },
            biodiversite_sols: { state: "defavorable" },
          },
        },
      }),
      mkMeasure("reg", {
        budget: { status: "sans_impact_budgetaire" },
        ecologie: { axes: { pollutions: { state: "favorable" } } },
      }),
      mkMeasure("unk", {
        budget: { status: "non_chiffre" },
        ecologie: { axes: { eau: { state: "non_evalue" } } },
      }),
    ]);

    expect(res.axes.climat_attenuation.buckets.favorable.measureCount).toBe(1);
    expect(res.axes.biodiversite_sols.buckets.defavorable.measureCount).toBe(1);
    expect(res.axes.pollutions.buckets.favorable.regulatoryMeasureCount).toBe(1);
    expect(res.axes.eau.buckets.non_evalue.unestimatedBudgetMeasureCount).toBe(1);

    for (const axisId of BUDGET_VERT_AXES) {
      const sum = Object.values(res.axes[axisId].buckets).reduce(
        (acc, b) => acc + b.measureCount,
        0,
      );
      expect(sum).toBe(3);
    }
  });

  it("gère l'Étage 2 physique avec couverture explicite et netTotal null si non quantifié", () => {
    const unquantified = computeEmpreinteV2([
      mkMeasure("m1", { ecologie: { axes: { climat_attenuation: { state: "favorable" } } } }),
      mkMeasure("m2", { ecologie: { axes: { climat_attenuation: { state: "defavorable" } } } }),
    ]);
    expect(unquantified.physical.co2.totalRelevantCount).toBe(2);
    expect(unquantified.physical.co2.quantifiedCount).toBe(0);
    expect(unquantified.physical.co2.netTotal).toBeNull();

    const quantified = computeEmpreinteV2([
      mkMeasure("m1", {
        ecologie: {
          axes: { climat_attenuation: { state: "favorable" } },
          physical: { co2TonnesPerYear: -3_000_000 },
        },
      }),
      mkMeasure("m2", {
        ecologie: {
          axes: { climat_attenuation: { state: "defavorable" } },
          physical: { co2TonnesPerYear: 1_000_000 },
        },
      }),
    ]);
    expect(quantified.physical.co2.reductionsTotal).toBe(-3_000_000);
    expect(quantified.physical.co2.augmentationsTotal).toBe(1_000_000);
    expect(quantified.physical.co2.netTotal).toBe(-2_000_000);
    expect(quantified.physical.co2.coverageRatio).toBe(1);
  });
});

describe("Chiffrage v2 — Simulations citoyennes & validation Zod", () => {
  it("conserve l'identité sur un overlay vide et remonte exactement les requalifications", () => {
    const official = [
      mkMeasure("m1", {
        budget: { status: "chiffre", kind: "depense", amountEur: 1_000_000_000, displayUnit: "Md€", horizon: "annuel" },
        ecologie: { axes: { eau: { state: "neutre" } } },
      }),
    ];

    const empty = applyCitizenOverlayV2(official, { overrides: {} });
    expect(computeBudgetV2(empty.effectiveMeasures)).toEqual(computeBudgetV2(official));

    const diff = computeSimulationDiffV2(official, {
      overrides: {
        m1: { axes: { eau: { state: "defavorable", justification: "Prélèvements accrus" } } },
      },
    });
    expect(diff.reclassifiedMeasures).toEqual([
      {
        measureId: "m1",
        measureTitle: "Mesure m1",
        axisId: "eau",
        from: "neutre",
        to: "defavorable",
      },
    ]);
    expect(diff.axisShifts.eau.defavorable.measureCountDelta).toBe(1);
    expect(diff.axisShifts.eau.neutre.measureCountDelta).toBe(-1);
  });

  it("rejette les payloads invalides via Zod (min > amount, javascript: URL, self-loop)", () => {
    expect(
      measureBudgetV2Schema.safeParse({
        status: "chiffre",
        kind: "depense",
        amountEur: 100,
        minEur: 200,
        displayUnit: "€",
        horizon: "annuel",
      }).success,
    ).toBe(false);

    expect(
      axisQualificationV2Schema.safeParse({
        state: "favorable",
        sourceUrl: "javascript:alert(1)",
      }).success,
    ).toBe(false);

    expect(
      measureRelationCreateSchema.safeParse({
        sourceMeasureId: "m1",
        targetMeasureId: "m1",
        type: "financee_par",
      }).success,
    ).toBe(false);
  });

  it("initialise toute nouvelle mesure en non_chiffre (jamais 0 €) et parse les séparateurs de milliers", () => {
    const fresh = newMeasure();
    expect(fresh.budgetV2?.status).toBe("non_chiffre");
    const inp = measureToCostingInputV2(fresh, "b-1", "Bloc");
    expect(inp.budget.status).toBe("non_chiffre");

    const parsedBudget = parseLegacyBudgetDisplay("− 1 500 M€/an");
    expect(parsedBudget.status).toBe("chiffre");
    if (parsedBudget.status === "chiffre") {
      expect(parsedBudget.amountEur).toBe(1_500_000_000);
      expect(parsedBudget.kind).toBe("depense");
    }

    const parsedEco = parseLegacyEcology({
      ...fresh,
      costing: {
        ...fresh.costing,
        sols: { display: "− 1 600 ha", value: -1600 },
      },
    });
    expect(parsedEco.physical?.solsHectares).toBe(-1600);
  });

  it("préserve budgetV2, ecologieV2, status, sources et smart lors d'une pioche (cloneMeasure)", () => {
    const srcMeasure = {
      ...newMeasure(),
      id: "m-src",
      title: "Isolation thermique",
      status: "validee" as const,
      budgetV2: {
        status: "chiffre" as const,
        kind: "depense" as const,
        amountEur: 5_000_000_000,
        displayUnit: "Md€" as const,
        horizon: "annuel" as const,
      },
      ecologieV2: {
        axes: { climat_attenuation: { state: "favorable" as const } },
        physical: { co2TonnesPerYear: -2_000_000 },
      },
      sources: [{ label: "ADEME", url: "https://www.ademe.fr" }],
    };

    const cloned = cloneMeasure(srcMeasure, {
      slug: "prog-source",
      programTitle: "Programme source",
    });
    expect(cloned.id).not.toBe(srcMeasure.id);
    expect(cloned.budgetV2).toEqual(srcMeasure.budgetV2);
    expect(cloned.ecologieV2).toEqual(srcMeasure.ecologieV2);
    expect(cloned.status).toBe("validee");
    expect(cloned.sources).toEqual(srcMeasure.sources);
    expect(cloned.copiedFrom?.sourceRef).toContain("m-src@prog-source");
  });
});
