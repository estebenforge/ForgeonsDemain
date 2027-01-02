import { describe, expect, it } from "vitest";
import {
  computeMacroLoopV3,
  defaultMacroParamsV3,
  macroLoopToCsv,
} from "../macro-loop";
import type { MeasureCostingInputV2 } from "../../v2/types";

const Md = 1_000_000_000;

function mkMeasure(
  id: string,
  title: string,
  budget: MeasureCostingInputV2["budget"],
): MeasureCostingInputV2 {
  return {
    measureId: id,
    title,
    blocId: "b-1",
    blocTitle: "Économie",
    budget,
    ecologie: { axes: {} },
  };
}

describe("Bouclage macroéconomique v3 (déterministe)", () => {
  it("reproduit la trajectoire tendancielle sans mesures", () => {
    const res = computeMacroLoopV3([]);
    expect(res.years).toHaveLength(5);
    expect(res.staticAvgAnnualBalanceEur).toBe(0);
    expect(res.endYear.dettePctPib).toBeCloseTo(res.endYear.baselineDettePctPib, 1);
  });

  it("distingue l'investissement public (multiplicateur élevé) d'une opération de bilan (multiplicateur ~0)", () => {
    const inv = computeMacroLoopV3([
      mkMeasure("m-1", "Plan rail", {
        status: "chiffre",
        kind: "depense",
        amountEur: 20 * Md,
        displayUnit: "Md€",
        horizon: "annuel",
        macroChannel: "investissement_public",
        sphere: "etat",
        rampUp: "immediat",
      }),
    ]);
    const bilan = computeMacroLoopV3([
      mkMeasure("m-2", "Rachat autoroutes", {
        status: "chiffre",
        kind: "depense",
        amountEur: 20 * Md,
        displayUnit: "Md€",
        horizon: "annuel",
        macroChannel: "operation_bilan",
        sphere: "etat",
        rampUp: "immediat",
      }),
    ]);

    expect(inv.years[0].croissanceReellePct).toBeGreaterThan(
      bilan.years[0].croissanceReellePct,
    );
    expect(inv.years[0].effetRetourFiscalEur).toBeGreaterThan(
      bilan.years[0].effetRetourFiscalEur,
    );
    expect(bilan.actifsPublicsCumulesEur).toBe(100 * Md);
  });

  it("détecte la falaise post-quinquennat et la règle d'or des collectivités", () => {
    const res = computeMacroLoopV3([
      mkMeasure("m-1", "Garde champêtre par commune", {
        status: "chiffre",
        kind: "depense",
        amountEur: 3 * Md,
        displayUnit: "Md€",
        horizon: "annuel",
        macroChannel: "consommation_publique",
        sphere: "collectivites",
        rampUp: "progressif_5ans",
      }),
      mkMeasure("m-2", "Taxe douanière charbon", {
        status: "chiffre",
        kind: "recette",
        amountEur: 30 * Md,
        displayUnit: "Md€",
        horizon: "annuel",
        macroChannel: "fiscalite_consommation_douanes",
        sphere: "etat",
        rampUp: "erosion_assiette",
      }),
    ]);

    const coll = res.bySphere.find((s) => s.sphere === "collectivites");
    expect(coll?.goldenRuleWarning).toBe(true);
    expect(res.postMandatCliffEur).toBeLessThan(-10 * Md);
    expect(res.alerts.some((a) => a.id === "collectivites-golden-rule")).toBe(true);
    expect(res.alerts.some((a) => a.id === "post-mandat-cliff")).toBe(true);
  });

  it("applique les chocs de régime (tension vs standard) et exporte un CSV valide", () => {
    const m = mkMeasure("m-1", "Plan investissement", {
      status: "chiffre",
      kind: "depense",
      amountEur: 25 * Md,
      minEur: 15 * Md,
      maxEur: 35 * Md,
      displayUnit: "Md€",
      horizon: "annuel",
      macroChannel: "investissement_public",
    });

    const std = computeMacroLoopV3([m], defaultMacroParamsV3("standard"));
    const tens = computeMacroLoopV3([m], defaultMacroParamsV3("tension"));

    expect(tens.endYear.deltaChargeInteretsEur).toBeGreaterThan(
      std.endYear.deltaChargeInteretsEur,
    );
    expect(tens.endYear.dettePctPib).toBeGreaterThan(std.endYear.dettePctPib);

    const csv = macroLoopToCsv(std);
    const lines = csv.split("\n");
    expect(lines).toHaveLength(6); // header + 5 années
    expect(lines[1].startsWith("2027;")).toBe(true);
  });

  it("réagit immédiatement à une modification de croissance tendancielle ou de choc de scénario", () => {
    const lowGrowth = computeMacroLoopV3([], {
      ...defaultMacroParamsV3("standard"),
      croissanceReelleTendancielle: 0.008,
    });
    const highGrowth = computeMacroLoopV3([], {
      ...defaultMacroParamsV3("standard"),
      croissanceReelleTendancielle: 0.025,
    });

    expect(highGrowth.endYear.dettePctPib).toBeLessThan(lowGrowth.endYear.dettePctPib - 3);
    expect(highGrowth.endYear.deficitPctPib).toBeGreaterThan(lowGrowth.endYear.deficitPctPib + 1);

    const customShock = computeMacroLoopV3([], {
      ...defaultMacroParamsV3("standard"),
      spreadShockBps: 250,
    });
    expect(customShock.endYear.dettePctPib).toBeGreaterThan(
      computeMacroLoopV3([], defaultMacroParamsV3("standard")).endYear.dettePctPib,
    );
  });

  it("modélise un effet en niveau de PIB sans mouvement perpétuel sur un choc de dépense massif", () => {
    const bigStimulus = computeMacroLoopV3([
      mkMeasure("m-big", "Plan de relance massif permanent", {
        status: "chiffre",
        kind: "depense",
        amountEur: 150 * Md,
        displayUnit: "Md€",
        horizon: "annuel",
        macroChannel: "transferts_modestes",
        sphere: "etat",
        rampUp: "immediat",
      }),
    ]);

    // Forte poussée de croissance en An 1, puis retour vers le tendanciel en An 3–5 (effet niveau)
    expect(bigStimulus.years[0].croissanceReellePct).toBeGreaterThan(3);
    expect(bigStimulus.years[4].croissanceReellePct).toBeLessThan(2);
    // Un déficit permanent de -150 Md€/an ne s'autofinance jamais (> 100 %) et fait monter la dette/PIB
    expect(bigStimulus.endYear.effetRetourFiscalEur).toBeLessThan(90 * Md);
    expect(bigStimulus.endYear.dettePctPib).toBeGreaterThan(
      bigStimulus.endYear.baselineDettePctPib + 8,
    );
  });

  it("n'inclut pas operation_bilan dans le déficit min/max et n'inverse jamais le cône d'incertitude", () => {
    const bilanOnly = computeMacroLoopV3([
      mkMeasure("m-bilan", "Rachat d'actifs publics", {
        status: "chiffre",
        kind: "depense",
        amountEur: 50 * Md,
        minEur: 40 * Md,
        maxEur: 60 * Md,
        displayUnit: "Md€",
        horizon: "ponctuel",
        yearOffset: 1,
        macroChannel: "operation_bilan",
      }),
    ]);

    for (const y of bilanOnly.years) {
      // Le solde central reste encadré par le cône [deficitPctPibMax, deficitPctPibMin]
      expect(y.deficitPctPibMin).toBeGreaterThanOrEqual(y.deficitPctPib);
      expect(y.deficitPctPibMax).toBeLessThanOrEqual(y.deficitPctPib);
      // L'opération de bilan ne fait pas plonger le déficit pire cas de 2 points de PIB
      expect(Math.abs(y.deficitPctPibMax - y.deficitPctPib)).toBeLessThan(0.5);
      // La dette reste encadrée et sans double comptage (sur +60 Md€ max, < +3 pts PIB vs baseline)
      expect(y.dettePctPibMin).toBeLessThanOrEqual(y.dettePctPib);
      expect(y.dettePctPibMax).toBeGreaterThanOrEqual(y.dettePctPib);
    }
    expect(
      bilanOnly.years[0].dettePctPibMax - bilanOnly.years[0].baselineDettePctPib,
    ).toBeLessThan(3);

    // Programme restrictif (retour fiscal négatif) : le cône reste cohérent
    const restrictive = computeMacroLoopV3([
      mkMeasure("m-tax", "Hausse fiscale massive", {
        status: "chiffre",
        kind: "recette",
        amountEur: 40 * Md,
        displayUnit: "Md€",
        horizon: "annuel",
        macroChannel: "fiscalite_consommation_douanes",
      }),
    ]);
    for (const y of restrictive.years) {
      expect(y.deficitPctPibMin).toBeGreaterThanOrEqual(y.deficitPctPib);
      expect(y.deficitPctPibMax).toBeLessThanOrEqual(y.deficitPctPib);
      expect(y.dettePctPibMin).toBeLessThanOrEqual(y.dettePctPib);
      expect(y.dettePctPibMax).toBeGreaterThanOrEqual(y.dettePctPib);
    }
  });
});
