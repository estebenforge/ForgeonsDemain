import macroV3Ref from "../../../../methodologie/v3/macro-multipliers.json";
import type {
  MacroChannel,
  MeasureCostingInputV2,
  MeasureRelationItem,
  PublicSphere,
  RampUpProfile,
} from "../v2/types";

export type MacroRegimeId = "standard" | "tension" | "rupture_monetaire";

export interface MacroLoopParamsV3 {
  regime: MacroRegimeId;
  pibInitialEur: number;
  depensesApuInitialEur: number;
  recettesApuInitialEur: number;
  detteInitialeEur: number;
  croissanceReelleTendancielle: number;
  inflationTendancielle: number;
  tauxApparentDetteInitial: number;
  tauxOat10AnsBase: number;
  maturiteMoyenneDetteAnnees: number;
  partDetteIndexeeInflation: number;
  elasticiteRecettesPibNominal: number;
  tauxFuitesImportations: number;
  sensibiliteSpreadParPtDettePib: number;
  /** Facteur global sur les multiplicateurs (ex. 1.0 Mésange/OFCE, 0.7 conservateur, 1.2 keynésien). */
  multiplierScale: number;
  /** Chocs de scénario éditables (pré-remplis par le régime sélectionné). */
  spreadShockBps: number;
  inflationShock: number;
  growthShock: number;
  /** Surcharge optionnelle de multiplicateur An 1 par canal. */
  channelMultiplierOverrides?: Partial<Record<MacroChannel, number>>;
}

export interface MacroYearPointV3 {
  yearIndex: number; // 1..5
  calendarYear: number; // 2027..2031
  // Baseline tendancielle (sans programme)
  baselinePibEur: number;
  baselineSoldeEur: number;
  baselineDeficitPctPib: number;
  baselineDetteEur: number;
  baselineDettePctPib: number;
  // Programme (scénario central après bouclage)
  depensesMesuresEur: number;
  recettesMesuresEur: number;
  soldeStatiqueMesuresEur: number;
  operationsBilanEur: number;
  effetRetourFiscalEur: number;
  deltaChargeInteretsEur: number;
  impulsionPibPct: number;
  croissanceReellePct: number;
  inflationPct: number;
  deltaEmploiMilliers: number;
  deltaBalanceCommercialeEur: number;
  pibEur: number;
  soldeTotalEur: number;
  deficitPctPib: number;
  detteBruteEur: number;
  dettePctPib: number;
  // Cône d'incertitude (fourchettes mesures min/max bouclées)
  deficitPctPibMin: number; // meilleur cas (déficit plus faible / excédent)
  deficitPctPibMax: number; // pire cas (déficit plus creusé)
  dettePctPibMin: number;
  dettePctPibMax: number;
}

export interface SphereSummaryV3 {
  sphere: PublicSphere;
  label: string;
  depensesAnnEur: number;
  recettesAnnEur: number;
  soldeAnnEur: number;
  measureCount: number;
  goldenRuleWarning: boolean;
}

export interface MacroCoherenceAlertV3 {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
}

export interface MacroLoopResultV3 {
  methodologyVersion: "v3";
  params: MacroLoopParamsV3;
  regimeLabel: string;
  // Synthèse 5 ans (annualisée)
  staticAvgAnnualBalanceEur: number;
  dynamicAvgAnnualBalanceEur: number;
  bouclageNetEffectAvgAnnualEur: number;
  // Rythme de croisière (An 6+) pour détecter la falaise post-quinquennat
  cruiseDepensesEur: number;
  cruiseRecettesEur: number;
  cruiseNetBalanceEur: number;
  postMandatCliffEur: number;
  // Patrimoine / actifs publics acquis sur 5 ans
  actifsPublicsCumulesEur: number;
  // Indicateurs fin de mandat (2031)
  endYear: MacroYearPointV3;
  years: MacroYearPointV3[];
  bySphere: SphereSummaryV3[];
  byChannel: Array<{
    channel: MacroChannel;
    label: string;
    depensesAnnEur: number;
    recettesAnnEur: number;
    measureCount: number;
  }>;
  alerts: MacroCoherenceAlertV3[];
}

export const MACRO_CHANNEL_META = macroV3Ref.channels;
export const MACRO_REGIME_META = macroV3Ref.regimes;
export const MACRO_RAMPUP_META = macroV3Ref.rampUpProfiles;

export const SPHERE_LABELS: Record<PublicSphere, string> = {
  etat: "État",
  secu: "Sécurité sociale (ASSO)",
  collectivites: "Collectivités locales (APUL)",
};

export function defaultMacroParamsV3(regime: MacroRegimeId = "standard"): MacroLoopParamsV3 {
  const b = macroV3Ref.baselineFrance;
  const r = macroV3Ref.regimes[regime];
  return {
    regime,
    pibInitialEur: b.pibInitialEur,
    depensesApuInitialEur: b.depensesApuInitialEur,
    recettesApuInitialEur: b.recettesApuInitialEur,
    detteInitialeEur: b.detteInitialeEur,
    croissanceReelleTendancielle: b.croissanceReelleTendancielle,
    inflationTendancielle: b.inflationTendancielle,
    tauxApparentDetteInitial: b.tauxApparentDetteInitial,
    tauxOat10AnsBase: b.tauxOat10AnsBase,
    maturiteMoyenneDetteAnnees: b.maturiteMoyenneDetteAnnees,
    partDetteIndexeeInflation: b.partDetteIndexeeInflation,
    elasticiteRecettesPibNominal: b.elasticiteRecettesPibNominal,
    tauxFuitesImportations: b.tauxFuitesImportations,
    sensibiliteSpreadParPtDettePib: b.sensibiliteSpreadParPtDettePib,
    multiplierScale: r.multiplierScale,
    spreadShockBps: r.spreadShockBps,
    inflationShock: r.inflationShock,
    growthShock: r.growthShock,
  };
}

/** Déduit un canal macro par défaut cohérent si la mesure n'en précise pas. */
export function inferDefaultChannel(input: MeasureCostingInputV2): MacroChannel {
  if (input.budget.status !== "chiffre") return "consommation_publique";
  if (input.budget.macroChannel) return input.budget.macroChannel;
  const text = `${input.blocTitle} ${input.title}`.toLowerCase();
  if (/expropriation|nationalisation|rachat|acquisition|renationalisation/.test(text)) {
    return "operation_bilan";
  }
  if (input.budget.kind === "depense") {
    if (/epr|rail|ferroviaire|infrastructure|fonderie|satellite|caserne|foyer|cité universitaire|recherche|cnrs|plan calcul|robotique|investissement/.test(text)) {
      return "investissement_public";
    }
    if (/rsa|minima|remboursement|gratuité|allocation|aidant|indemnisation|chômage/.test(text)) {
      return "transferts_modestes";
    }
    return "consommation_publique";
  }
  // kind === "recette" ou "redeploiement"
  if (/tva|douan|tci|kilométrique|ticpe|redevance|luxe|carbone/.test(text)) {
    return "fiscalite_consommation_douanes";
  }
  if (/isf|héritage|foncière|polypropriétaire|patrimoine|ttf|transactions financières|dutreil/.test(text)) {
    return "fiscalite_patrimoine";
  }
  if (/cice|rgdu|cir|cotisation|ppv|niches.*travail|urssaf|impôt/.test(text)) {
    return "fiscalite_production_travail";
  }
  return "consommation_publique";
}

/** Déduit une sphère publique par défaut si non renseignée. */
export function inferDefaultSphere(input: MeasureCostingInputV2): PublicSphere {
  if (input.budget.status === "chiffre" && input.budget.sphere) {
    return input.budget.sphere;
  }
  const text = `${input.blocTitle} ${input.title}`.toLowerCase();
  if (/santé|sécurité sociale|ehpad|retraite|chômage|rsa|caisse|cpam|mutuelle|complémentaire|dentaire|psychologue|handicap|urssaf|apl/.test(text)) {
    return "secu";
  }
  if (/commune|communal|garde champêtre|région|département|maire|municipal|crèche|foncière|paris|ase|protection de l’enfance/.test(text)) {
    return "collectivites";
  }
  return "etat";
}

function getRampWeights(profile: RampUpProfile | undefined, horizon: "annuel" | "mandat" | "ponctuel", yearOffset?: number): {
  weights: number[];
  cruiseFactor: number;
} {
  if (horizon === "ponctuel") {
    const w = [0, 0, 0, 0, 0];
    const idx = Math.min(4, Math.max(0, (yearOffset ?? 1) - 1));
    w[idx] = 1;
    return { weights: w, cruiseFactor: 0 };
  }
  const p = profile ?? "immediat";
  const meta = macroV3Ref.rampUpProfiles[p];
  if (horizon === "mandat") {
    // Pour un montant "mandat" (total 5 ans), on répartit selon le profil normalisé pour que la somme = 1
    const sum = meta.weights.reduce((a, b) => a + b, 0) || 1;
    return {
      weights: meta.weights.map((x) => x / sum),
      cruiseFactor: (meta.weights[4] / sum) * meta.cruiseFactor,
    };
  }
  return { weights: meta.weights, cruiseFactor: meta.cruiseFactor };
}

/**
 * Calcule le bouclage macroéconomique semi-structurel sur 5 ans (2027–2031).
 * 100 % pur et déterministe : mêmes entrées = mêmes sorties.
 */
export function computeMacroLoopV3(
  inputs: MeasureCostingInputV2[],
  paramsOverride?: Partial<MacroLoopParamsV3>,
  relations: MeasureRelationItem[] = [],
): MacroLoopResultV3 {
  const regime = paramsOverride?.regime ?? "standard";
  const baseParams = defaultMacroParamsV3(regime);
  const params: MacroLoopParamsV3 = { ...baseParams, ...paramsOverride, regime };
  const regimeMeta = macroV3Ref.regimes[regime];

  const H = 5;
  const startYear = macroV3Ref.baselineFrance.startYear;

  // Séries annuelles par canal (central, min, max)
  type YearlyTriple = { dep: number[]; rec: number[]; bilan: number[] };
  const channelSeries: Record<MacroChannel, YearlyTriple> = {
    investissement_public: { dep: Array(H).fill(0), rec: Array(H).fill(0), bilan: Array(H).fill(0) },
    consommation_publique: { dep: Array(H).fill(0), rec: Array(H).fill(0), bilan: Array(H).fill(0) },
    transferts_modestes: { dep: Array(H).fill(0), rec: Array(H).fill(0), bilan: Array(H).fill(0) },
    fiscalite_patrimoine: { dep: Array(H).fill(0), rec: Array(H).fill(0), bilan: Array(H).fill(0) },
    fiscalite_consommation_douanes: { dep: Array(H).fill(0), rec: Array(H).fill(0), bilan: Array(H).fill(0) },
    fiscalite_production_travail: { dep: Array(H).fill(0), rec: Array(H).fill(0), bilan: Array(H).fill(0) },
    operation_bilan: { dep: Array(H).fill(0), rec: Array(H).fill(0), bilan: Array(H).fill(0) },
  };

  const yearlyDepCentral = Array(H).fill(0);
  const yearlyRecCentral = Array(H).fill(0);
  const yearlyDepMin = Array(H).fill(0);
  const yearlyDepMax = Array(H).fill(0);
  const yearlyRecMin = Array(H).fill(0);
  const yearlyRecMax = Array(H).fill(0);
  const yearlyBilan = Array(H).fill(0);
  const yearlyBilanMin = Array(H).fill(0);
  const yearlyBilanMax = Array(H).fill(0);

  let staticMandatDep = 0;
  let staticMandatRec = 0;
  let cruiseDepensesEur = 0;
  let cruiseRecettesEur = 0;
  let actifsPublicsCumulesEur = 0;
  let unestimatedCount = 0;
  const unestimatedIds = new Set<string>();

  const sphereAcc: Record<PublicSphere, { dep: number; rec: number; count: number }> = {
    etat: { dep: 0, rec: 0, count: 0 },
    secu: { dep: 0, rec: 0, count: 0 },
    collectivites: { dep: 0, rec: 0, count: 0 },
  };
  const channelCounts: Record<MacroChannel, number> = {
    investissement_public: 0,
    consommation_publique: 0,
    transferts_modestes: 0,
    fiscalite_patrimoine: 0,
    fiscalite_consommation_douanes: 0,
    fiscalite_production_travail: 0,
    operation_bilan: 0,
  };

  for (const inp of inputs) {
    const b = inp.budget;
    if (b.status === "non_chiffre") {
      unestimatedCount++;
      unestimatedIds.add(inp.measureId);
      continue;
    }
    if (b.status !== "chiffre") continue;

    const ch = inferDefaultChannel(inp);
    const sp = inferDefaultSphere(inp);
    const { weights, cruiseFactor } = getRampWeights(b.rampUp, b.horizon, b.yearOffset);
    const effMin = b.minEur ?? b.amountEur;
    const effMax = b.maxEur ?? b.amountEur;

    channelCounts[ch]++;
    sphereAcc[sp].count++;

    const mandatMult = b.horizon === "annuel" ? H : 1;
    if (b.kind === "depense") {
      if (ch !== "operation_bilan") {
        staticMandatDep += b.amountEur * mandatMult;
        cruiseDepensesEur += b.amountEur * cruiseFactor;
        sphereAcc[sp].dep += (b.amountEur * mandatMult) / H;
      }
    } else if (b.kind === "recette") {
      staticMandatRec += b.amountEur * mandatMult;
      cruiseRecettesEur += b.amountEur * cruiseFactor;
      sphereAcc[sp].rec += (b.amountEur * mandatMult) / H;
    }

    if (macroV3Ref.channels[ch].isAssetFormation && b.kind === "depense") {
      actifsPublicsCumulesEur += b.amountEur * mandatMult;
    }

    for (let t = 0; t < H; t++) {
      const w = weights[t];
      if (w === 0) continue;
      if (b.kind === "depense") {
        const val = b.amountEur * w;
        if (ch === "operation_bilan") {
          yearlyBilan[t] += val;
          yearlyBilanMin[t] += effMin * w;
          yearlyBilanMax[t] += effMax * w;
          channelSeries[ch].bilan[t] += val;
        } else {
          yearlyDepCentral[t] += val;
          yearlyDepMin[t] += effMin * w;
          yearlyDepMax[t] += effMax * w;
          channelSeries[ch].dep[t] += val;
        }
      } else if (b.kind === "recette") {
        const val = b.amountEur * w;
        yearlyRecCentral[t] += val;
        channelSeries[ch].rec[t] += val;
        yearlyRecMin[t] += effMin * w;
        yearlyRecMax[t] += effMax * w;
      }
    }
  }

  // Simulation dynamique année par année (Baseline vs Programme + bornes min/max)
  const years: MacroYearPointV3[] = [];
  let basePibReal = params.pibInitialEur;
  let basePrice = 1;
  let basePib = params.pibInitialEur;
  let baseDep = params.depensesApuInitialEur;
  let baseRec = params.recettesApuInitialEur;
  let baseDette = params.detteInitialeEur;

  let progPibReal = params.pibInitialEur;
  let progPrice = 1;
  let progPib = params.pibInitialEur;
  let progDette = params.detteInitialeEur;
  let progDetteMin = params.detteInitialeEur;
  let progDetteMax = params.detteInitialeEur;
  let cumulSupplyGainPct = 0;
  let cumulRegimeGrowthLevel = 0;
  let apparentExtraSpread = 0;
  let cumulRetourFiscal = 0;
  let cumulDeltaInterets = 0;
  let maxImpulsionPct = 0;

  for (let t = 0; t < H; t++) {
    // 1. Trajectoire tendancielle (sans programme) :
    // Recettes suivent le PIB nominal ; dépenses tendancielles suivent inflation + 0,4 % volume
    basePibReal = basePibReal * (1 + params.croissanceReelleTendancielle);
    basePrice = basePrice * (1 + params.inflationTendancielle);
    const baseNomGrowth =
      (1 + params.croissanceReelleTendancielle) * (1 + params.inflationTendancielle) - 1;
    basePib = basePibReal * basePrice;
    baseRec = baseRec * (1 + baseNomGrowth);
    baseDep = baseDep * (1 + params.inflationTendancielle + 0.004);
    const baseSolde = baseRec - baseDep;
    baseDette = baseDette - baseSolde;

    // 2. Impulsion budgétaire pondérée par canal (Mésange / OFCE)
    let rawDemandImpulseEur = 0;
    let inflationPushEur = 0;
    let importLeakEur = 0;

    for (const ch of Object.keys(channelSeries) as MacroChannel[]) {
      const meta = macroV3Ref.channels[ch];
      const baseMult =
        params.channelMultiplierOverrides?.[ch] ?? meta.multipliers[t];
      const mult = baseMult * params.multiplierScale;

      // Dépense = stimulus positif ; Recette fiscale = frein négatif
      const netFlow = channelSeries[ch].dep[t] - channelSeries[ch].rec[t];
      rawDemandImpulseEur += netFlow * mult;

      // Hausse de fiscalité conso/douanes ou production -> poussée inflationniste
      if (channelSeries[ch].rec[t] > 0 && meta.inflationPassThrough > 0) {
        inflationPushEur += channelSeries[ch].rec[t] * meta.inflationPassThrough;
      }
      if (channelSeries[ch].dep[t] > 0 && meta.importLeakage > 0) {
        importLeakEur += channelSeries[ch].dep[t] * meta.importLeakage;
      }
    }

    // Contrainte d'offre / output gap (effet en NIVEAU de PIB, jamais cumul infini en taux de croissance) :
    // Au-delà de 2,5 % PIB d'impulsion, rendement marginal décroissant + surchauffe inflationniste.
    const rawImpulsePct = rawDemandImpulseEur / basePib;
    const threshold = macroV3Ref.baselineFrance.seuilSurchauffeImpulsionPib;
    let effectiveImpulsePct = rawImpulsePct;
    let overheatingInflation = 0;
    if (rawImpulsePct > threshold) {
      const excess = rawImpulsePct - threshold;
      effectiveImpulsePct = threshold + excess * 0.3;
      overheatingInflation = excess * 0.3;
    } else if (rawImpulsePct < -threshold) {
      const excess = -rawImpulsePct - threshold;
      effectiveImpulsePct = -(threshold + excess * 0.75);
    }
    if (Math.abs(rawImpulsePct) > maxImpulsionPct) {
      maxImpulsionPct = Math.abs(rawImpulsePct);
    }

    // Chocs de régime macro éditables + dividende productif de l'investissement public sur le PIB potentiel
    const regimeGrowthShock = t < 2 ? params.growthShock : params.growthShock * 0.35;
    const regimeInflationShock = t < 3 ? params.inflationShock : params.inflationShock * 0.5;
    const outputGap = Math.max(-0.08, Math.min(0.055, effectiveImpulsePct * 0.75));
    cumulSupplyGainPct += Math.min(
      0.008,
      (channelSeries.investissement_public.dep[t] / basePib) * 0.08,
    );
    cumulRegimeGrowthLevel += regimeGrowthShock;

    const prevProgPibReal = progPibReal;
    progPibReal =
      basePibReal *
      Math.max(0.75, 1 + outputGap + cumulSupplyGainPct + cumulRegimeGrowthLevel);
    const realGrowth = progPibReal / prevProgPibReal - 1;

    const inflation = Math.max(
      0,
      params.inflationTendancielle +
        (inflationPushEur / basePib) * 0.65 +
        overheatingInflation +
        regimeInflationShock,
    );
    progPrice = progPrice * (1 + inflation);
    progPib = progPibReal * progPrice;

    // 3. Emploi (loi d'Okun sur ~30 M d'actifs) & Balance commerciale
    const deltaRealGrowth = realGrowth - params.croissanceReelleTendancielle;
    const deltaEmploiMilliers = Math.round(
      deltaRealGrowth * macroV3Ref.baselineFrance.okunCoefficient * 30000,
    );
    const deltaBalanceCommercialeEur = -Math.round(
      importLeakEur + Math.max(0, outputGap) * basePib * params.tauxFuitesImportations * 0.5,
    );

    // 4. Effet de retour fiscal endogène réaliste :
    // - Gain d'activité réelle × élasticité PO (~45 %)
    // - Effet net du surcroît d'inflation : recettes indexées à 100 %, mais dépenses APU tendancielles
    //   indexées à 90 % (retraites, prestations, salaires, achats) — évite tout « miracle inflationniste ».
    const deltaPibRealValuedEur = (progPibReal - basePibReal) * basePrice;
    const realFiscalReturnEur = deltaPibRealValuedEur * params.elasticiteRecettesPibNominal;
    const extraPriceRatio = progPrice / basePrice - 1;
    const inflationPrimaryNetEur = extraPriceRatio * (baseRec - 0.9 * baseDep);
    const effetRetourFiscalEur = Math.round(realFiscalReturnEur + inflationPrimaryNetEur);
    cumulRetourFiscal += effetRetourFiscalEur;

    // 5. Dynamique de la dette et charge d'intérêts différentielle (maturité 8,5 ans + OATi 10 %)
    const prevDettePct = (progDette / progPib) * 100;
    const baseDettePctPrev = (baseDette / basePib) * 100;
    const extraDettePts = Math.max(0, prevDettePct - baseDettePctPrev);
    const marginalExtraSpread =
      params.spreadShockBps / 10000 +
      extraDettePts * params.sensibiliteSpreadParPtDettePib;

    const rollShare = Math.min(1, 1 / Math.max(1, params.maturiteMoyenneDetteAnnees));
    apparentExtraSpread =
      apparentExtraSpread * (1 - rollShare) + marginalExtraSpread * rollShare;

    const deltaInflation = inflation - params.inflationTendancielle;
    const oatiExtraCost =
      progDette * params.partDetteIndexeeInflation * Math.max(0, deltaInflation);
    const rateSpreadCost = progDette * Math.max(0, apparentExtraSpread);
    const deltaChargeInteretsEur = Math.round(oatiExtraCost + rateSpreadCost);
    cumulDeltaInterets += deltaChargeInteretsEur;

    const soldeStatique = yearlyRecCentral[t] - yearlyDepCentral[t];
    const soldeTotalEur = Math.round(
      baseSolde + soldeStatique + effetRetourFiscalEur - deltaChargeInteretsEur,
    );

    // Dette brute Maastricht inclut les opérations de bilan (ex. nationalisations indemnisées)
    progDette = Math.round(progDette - soldeTotalEur + yearlyBilan[t]);

    // Bornes min / max symétriques autour de la trajectoire centrale
    // (meilleur cas = recMax - depMin, pire cas = recMin - depMax ; opérations de bilan
    //  strictement séparées du solde Maastricht et comptées 1× dans la dette brute).
    const retourBest =
      effetRetourFiscalEur >= 0
        ? effetRetourFiscalEur * 1.15
        : effetRetourFiscalEur * 0.85;
    const retourWorst =
      effetRetourFiscalEur >= 0
        ? effetRetourFiscalEur * 0.7
        : effetRetourFiscalEur * 1.2;
    const soldeBestRaw =
      baseSolde +
      (yearlyRecMax[t] - yearlyDepMin[t]) +
      retourBest -
      deltaChargeInteretsEur * 0.8;
    const soldeWorstRaw =
      baseSolde +
      (yearlyRecMin[t] - yearlyDepMax[t]) +
      retourWorst -
      deltaChargeInteretsEur * 1.25;
    const soldeBest = Math.round(Math.max(soldeTotalEur, soldeBestRaw));
    const soldeWorst = Math.round(Math.min(soldeTotalEur, soldeWorstRaw));
    progDetteMin = Math.round(
      Math.min(progDette, progDetteMin - soldeBest + yearlyBilanMin[t]),
    );
    progDetteMax = Math.round(
      Math.max(progDette, progDetteMax - soldeWorst + yearlyBilanMax[t]),
    );

    years.push({
      yearIndex: t + 1,
      calendarYear: startYear + t,
      baselinePibEur: Math.round(basePib),
      baselineSoldeEur: Math.round(baseSolde),
      baselineDeficitPctPib: +((baseSolde / basePib) * 100).toFixed(2),
      baselineDetteEur: Math.round(baseDette),
      baselineDettePctPib: +((baseDette / basePib) * 100).toFixed(1),
      depensesMesuresEur: Math.round(yearlyDepCentral[t]),
      recettesMesuresEur: Math.round(yearlyRecCentral[t]),
      soldeStatiqueMesuresEur: Math.round(soldeStatique),
      operationsBilanEur: Math.round(yearlyBilan[t]),
      effetRetourFiscalEur,
      deltaChargeInteretsEur,
      impulsionPibPct: +(rawImpulsePct * 100).toFixed(2),
      croissanceReellePct: +(realGrowth * 100).toFixed(2),
      inflationPct: +(inflation * 100).toFixed(2),
      deltaEmploiMilliers,
      deltaBalanceCommercialeEur,
      pibEur: Math.round(progPib),
      soldeTotalEur,
      deficitPctPib: +((soldeTotalEur / progPib) * 100).toFixed(2),
      detteBruteEur: progDette,
      dettePctPib: +((progDette / progPib) * 100).toFixed(1),
      deficitPctPibMin: +((soldeBest / progPib) * 100).toFixed(2),
      deficitPctPibMax: +((soldeWorst / progPib) * 100).toFixed(2),
      dettePctPibMin: +((progDetteMin / progPib) * 100).toFixed(1),
      dettePctPibMax: +((progDetteMax / progPib) * 100).toFixed(1),
    });
  }

  const staticAvgAnnualBalanceEur = Math.round((staticMandatRec - staticMandatDep) / H);
  const bouclageNetEffectAvgAnnualEur = Math.round(
    (cumulRetourFiscal - cumulDeltaInterets) / H,
  );
  const dynamicAvgAnnualBalanceEur =
    staticAvgAnnualBalanceEur + bouclageNetEffectAvgAnnualEur;
  const cruiseNetBalanceEur = Math.round(cruiseRecettesEur - cruiseDepensesEur);
  const postMandatCliffEur = cruiseNetBalanceEur - staticAvgAnnualBalanceEur;

  const bySphere: SphereSummaryV3[] = (["etat", "secu", "collectivites"] as PublicSphere[]).map(
    (sphere) => {
      const s = sphereAcc[sphere];
      const solde = Math.round(s.rec - s.dep);
      return {
        sphere,
        label: SPHERE_LABELS[sphere],
        depensesAnnEur: Math.round(s.dep),
        recettesAnnEur: Math.round(s.rec),
        soldeAnnEur: solde,
        measureCount: s.count,
        goldenRuleWarning: sphere === "collectivites" && solde < -500_000_000,
      };
    },
  );

  const byChannel = (Object.keys(channelSeries) as MacroChannel[]).map((ch) => ({
    channel: ch,
    label: macroV3Ref.channels[ch].shortLabel,
    depensesAnnEur: Math.round(
      (channelSeries[ch].dep.reduce((a, b) => a + b, 0) +
        channelSeries[ch].bilan.reduce((a, b) => a + b, 0)) /
        H,
    ),
    recettesAnnEur: Math.round(channelSeries[ch].rec.reduce((a, b) => a + b, 0) / H),
    measureCount: channelCounts[ch],
  }));

  // Alertes automatiques de cohérence macroéconomique
  const alerts: MacroCoherenceAlertV3[] = [];
  if (unestimatedCount > 0) {
    alerts.push({
      id: "unestimated-regime-shocks",
      severity: unestimatedCount >= 5 ? "critical" : "warning",
      title: `${unestimatedCount} mesure${unestimatedCount > 1 ? "s" : ""} non chiffrable${unestimatedCount > 1 ? "s" : ""} en statique`,
      detail:
        "Des mesures de rupture (ou référendums ouverts) ne sont pas incluses dans le solde comptable ; utilisez le sélecteur de régime macro pour tester leur sensibilité.",
    });
  }
  if (maxImpulsionPct > macroV3Ref.baselineFrance.seuilSurchauffeImpulsionPib) {
    alerts.push({
      id: "supply-bottleneck",
      severity: "warning",
      title: `Risque de surchauffe / goulots d'offre (impulsion jusqu'à ${(maxImpulsionPct * 100).toFixed(1)} % du PIB)`,
      detail:
        "Le moteur applique un amortissement non linéaire des multiplicateurs au-delà de 2,5 % de PIB d'impulsion et un surcroît d'inflation sectorielle.",
    });
  }
  if (postMandatCliffEur < -10_000_000_000) {
    alerts.push({
      id: "post-mandat-cliff",
      severity: "warning",
      title: `Falaise budgétaire post-quinquennat (${(postMandatCliffEur / 1e9).toFixed(1)} Md€/an en An 6+)`,
      detail:
        "La montée en charge des investissements et l'érosion d'assiette des taxes comportementales creusent le solde au-delà de 2031.",
    });
  }
  const coll = bySphere.find((s) => s.sphere === "collectivites");
  if (coll?.goldenRuleWarning) {
    alerts.push({
      id: "collectivites-golden-rule",
      severity: "warning",
      title: `Collectivités locales en déficit net (${(coll.soldeAnnEur / 1e9).toFixed(1)} Md€/an)`,
      detail:
        "Soumises à la règle d'or (interdiction d'emprunter pour du fonctionnement), ces mesures exigent une dotation compensatrice de l'État.",
    });
  }
  const tensions = relations.filter((r) => r.type === "en_tension_avec");
  if (tensions.length > 0) {
    alerts.push({
      id: "measure-tensions",
      severity: "warning",
      title: `${tensions.length} tension${tensions.length > 1 ? "s" : ""} déclarée${tensions.length > 1 ? "s" : ""} entre mesures`,
      detail:
        "Des mesures du programme ont des effets macroéconomiques partiellement contradictoires (lien « en tension avec »).",
    });
  }
  const fragileDeps = relations.filter(
    (r) =>
      r.type === "depend_de" &&
      (unestimatedIds.has(r.targetMeasureId) || unestimatedIds.has(r.sourceMeasureId)),
  );
  if (fragileDeps.length > 0) {
    alerts.push({
      id: "fragile-dependencies",
      severity: "info",
      title: `${fragileDeps.length} dépendance${fragileDeps.length > 1 ? "s" : ""} liée${fragileDeps.length > 1 ? "s" : ""} à une mesure non chiffrée`,
      detail:
        "Le rendement ou la faisabilité de certaines mesures chiffrées dépend d'une réforme structurelle marquée non chiffrée.",
    });
  }

  return {
    methodologyVersion: "v3",
    params,
    regimeLabel: regimeMeta.label,
    staticAvgAnnualBalanceEur,
    dynamicAvgAnnualBalanceEur,
    bouclageNetEffectAvgAnnualEur,
    cruiseDepensesEur: Math.round(cruiseDepensesEur),
    cruiseRecettesEur: Math.round(cruiseRecettesEur),
    cruiseNetBalanceEur,
    postMandatCliffEur: Math.round(postMandatCliffEur),
    actifsPublicsCumulesEur: Math.round(actifsPublicsCumulesEur),
    endYear: years[years.length - 1],
    years,
    bySphere,
    byChannel,
    alerts,
  };
}

/** Exporte la matrice annuelle 2027–2031 en CSV (séparateur « ; » compatible Excel FR). */
export function macroLoopToCsv(result: MacroLoopResultV3): string {
  const headers = [
    "Annee",
    "PIB_Tendanciel_MdEUR",
    "PIB_Programme_MdEUR",
    "Croissance_Reelle_Pct",
    "Inflation_Pct",
    "Delta_Emploi_Milliers",
    "Depenses_Mesures_MdEUR",
    "Recettes_Mesures_MdEUR",
    "Solde_Statique_Mesures_MdEUR",
    "Operations_Bilan_MdEUR",
    "Effet_Retour_Fiscal_MdEUR",
    "Delta_Charge_Interets_MdEUR",
    "Solde_Total_MdEUR",
    "Deficit_Tendanciel_PctPIB",
    "Deficit_Programme_PctPIB",
    "Deficit_MeilleurCas_PctPIB",
    "Deficit_PireCas_PctPIB",
    "Dette_Tendancielle_PctPIB",
    "Dette_Programme_PctPIB",
    "Dette_MeilleurCas_PctPIB",
    "Dette_PireCas_PctPIB",
  ];
  const toMd = (eur: number) => (eur / 1e9).toFixed(2);
  const rows = result.years.map((y) =>
    [
      y.calendarYear,
      toMd(y.baselinePibEur),
      toMd(y.pibEur),
      y.croissanceReellePct.toFixed(2),
      y.inflationPct.toFixed(2),
      y.deltaEmploiMilliers,
      toMd(y.depensesMesuresEur),
      toMd(y.recettesMesuresEur),
      toMd(y.soldeStatiqueMesuresEur),
      toMd(y.operationsBilanEur),
      toMd(y.effetRetourFiscalEur),
      toMd(y.deltaChargeInteretsEur),
      toMd(y.soldeTotalEur),
      y.baselineDeficitPctPib.toFixed(2),
      y.deficitPctPib.toFixed(2),
      y.deficitPctPibMin.toFixed(2),
      y.deficitPctPibMax.toFixed(2),
      y.baselineDettePctPib.toFixed(1),
      y.dettePctPib.toFixed(1),
      y.dettePctPibMin.toFixed(1),
      y.dettePctPibMax.toFixed(1),
    ].join(";"),
  );
  return [headers.join(";"), ...rows].join("\n");
}
