"use client";

import { useMemo, useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  computeMacroLoopV3,
  defaultMacroParamsV3,
  MACRO_REGIME_META,
  macroLoopToCsv,
  type MacroLoopParamsV3,
  type MacroRegimeId,
} from "@/lib/chiffrage/v3";
import {
  BUDGET_DISPLAY_UNITS,
  BUDGET_HORIZONS,
  BUDGET_KINDS,
  computeBudgetV2,
  formatEur,
  fromCanonicalEur,
  MACRO_CHANNELS,
  PUBLIC_SPHERES,
  RAMP_UP_PROFILES,
  toCanonicalEur,
  type BudgetDisplayUnit,
  type BudgetHorizon,
  type BudgetKind,
  type MacroChannel,
  type MeasureBudgetV2,
  type MeasureCostingInputV2,
  type MeasureRelationItem,
  type PublicSphere,
  type RampUpProfile,
} from "@/lib/chiffrage/v2";
import {
  quickUpdateMeasureBudgetAction,
  saveMacroSimulationAction,
} from "@/app/(public)/programme/[slug]/budget/actions";

function fmtMd(eur: number, signed = false): string {
  const md = eur / 1e9;
  const prefix = signed && md > 0 ? "+" : "";
  return `${prefix}${md.toFixed(1).replace(".", ",")} Md€`;
}

type ChartMode = "dette" | "deficit" | "croissance";

export function MacroLoopV3Panel({
  programId,
  slug,
  programTitle,
  canEditOfficial,
  inputs: initialInputs,
  relations,
}: {
  programId: string;
  slug: string;
  programTitle: string;
  canEditOfficial: boolean;
  inputs: MeasureCostingInputV2[];
  relations: MeasureRelationItem[];
}) {
  const router = useRouter();
  const [inputs, setInputs] = useState<MeasureCostingInputV2[]>(initialInputs);
  const [regime, setRegime] = useState<MacroRegimeId>("standard");
  const [params, setParams] = useState<MacroLoopParamsV3>(() =>
    defaultMacroParamsV3("standard"),
  );
  const [chartMode, setChartMode] = useState<ChartMode>("dette");
  const [showAtelier, setShowAtelier] = useState(false);
  const [showEquations, setShowEquations] = useState(false);
  const [showSimForm, setShowSimForm] = useState(false);
  const [simTitle, setSimTitle] = useState("");
  const [simMsg, setSimMsg] = useState<{ ok?: string; err?: string } | null>(null);
  const [savingSim, startSavingSim] = useTransition();

  // État du tableau récapitulatif & édition inline des mesures
  const [search, setSearch] = useState("");
  const [blocFilter, setBlocFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<
    "all" | "chiffre" | "non_chiffre" | "sans_impact_budgetaire"
  >("chiffre");
  const [page, setPage] = useState(0);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState<{
    status: MeasureBudgetV2["status"];
    kind: BudgetKind;
    amount: string;
    unit: BudgetDisplayUnit;
    horizon: BudgetHorizon;
    macroChannel: MacroChannel | "";
    sphere: PublicSphere | "";
    rampUp: RampUpProfile | "";
    note: string;
  } | null>(null);
  const [editFeedback, setEditFeedback] = useState<string | null>(null);
  const [savingMeasure, startSavingMeasure] = useTransition();

  const budgetSummary = useMemo(() => computeBudgetV2(inputs), [inputs]);
  const result = useMemo(
    () => computeMacroLoopV3(inputs, { ...params, regime }, relations),
    [inputs, params, regime, relations],
  );

  const blocsList = useMemo(() => {
    const seen = new Map<string, string>();
    for (const m of inputs) seen.set(m.blocId, m.blocTitle);
    return [...seen.entries()].map(([id, title]) => ({ id, title }));
  }, [inputs]);

  const filteredMeasures = useMemo(() => {
    const q = search.trim().toLowerCase();
    return inputs.filter((m) => {
      if (blocFilter !== "all" && m.blocId !== blocFilter) return false;
      if (statusFilter !== "all" && m.budget.status !== statusFilter) return false;
      if (q && !m.title.toLowerCase().includes(q) && !m.blocTitle.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [inputs, search, blocFilter, statusFilter]);

  const PAGE_SIZE = 40;
  const totalPages = Math.max(1, Math.ceil(filteredMeasures.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages - 1);
  const pageSlice = filteredMeasures.slice(
    safePage * PAGE_SIZE,
    (safePage + 1) * PAGE_SIZE,
  );

  function selectRegime(next: MacroRegimeId) {
    setRegime(next);
    setParams(defaultMacroParamsV3(next));
  }

  function startEdit(m: MeasureCostingInputV2) {
    setEditingId(m.measureId);
    setEditFeedback(null);
    const b = m.budget;
    if (b.status === "chiffre") {
      setEditDraft({
        status: "chiffre",
        kind: b.kind,
        amount: String(fromCanonicalEur(b.amountEur, b.displayUnit)),
        unit: b.displayUnit,
        horizon: b.horizon,
        macroChannel: b.macroChannel ?? "",
        sphere: b.sphere ?? "",
        rampUp: b.rampUp ?? "",
        note: b.note ?? "",
      });
    } else {
      setEditDraft({
        status: b.status,
        kind: "depense",
        amount: "0",
        unit: "M€",
        horizon: "annuel",
        macroChannel: "",
        sphere: "",
        rampUp: "",
        note: b.note ?? "",
      });
    }
  }

  function commitInlineEdit(measureId: string) {
    if (!editDraft) return;
    let nextBudget: MeasureBudgetV2;
    if (editDraft.status === "chiffre") {
      const parsed = Number(editDraft.amount.replace(",", "."));
      if (!Number.isFinite(parsed) || parsed < 0) {
        setEditFeedback("Montant numérique invalide.");
        return;
      }
      const amountEur = toCanonicalEur(parsed, editDraft.unit);
      nextBudget = {
        status: "chiffre",
        kind: editDraft.kind,
        amountEur,
        displayUnit: editDraft.unit,
        horizon: editDraft.horizon,
        ...(editDraft.macroChannel ? { macroChannel: editDraft.macroChannel } : {}),
        ...(editDraft.sphere ? { sphere: editDraft.sphere } : {}),
        ...(editDraft.rampUp ? { rampUp: editDraft.rampUp } : {}),
        ...(editDraft.note.trim() ? { note: editDraft.note.trim() } : {}),
      };
    } else {
      nextBudget = {
        status: editDraft.status,
        ...(editDraft.note.trim() ? { note: editDraft.note.trim() } : {}),
      };
    }

    // Mise à jour optimiste immédiate → le bouclage macro & les graphes réagissent sur-le-champ !
    setInputs((prev) =>
      prev.map((item) =>
        item.measureId === measureId ? { ...item, budget: nextBudget } : item,
      ),
    );
    setEditingId(null);

    startSavingMeasure(async () => {
      const res = await quickUpdateMeasureBudgetAction({
        programId,
        slug,
        measureId,
        budgetV2: nextBudget,
      });
      if ("error" in res) {
        setEditFeedback(`Erreur sauvegarde : ${res.error}`);
      } else {
        setEditFeedback("✓ Mesure enregistrée et bouclage recalculé.");
        setTimeout(() => setEditFeedback(null), 3000);
      }
    });
  }

  function handleSaveSimulation() {
    const title =
      simTitle.trim() ||
      `Bouclage ${MACRO_REGIME_META[regime].label.split("(")[0].trim()} (g=${(params.croissanceReelleTendancielle * 100).toFixed(1)}%)`;
    setSimMsg(null);
    startSavingSim(async () => {
      const res = await saveMacroSimulationAction({
        programId,
        slug,
        title,
        description: `Régime ${regime} · Croissance ${(params.croissanceReelleTendancielle * 100).toFixed(1)}% · Inflation ${(params.inflationTendancielle * 100).toFixed(1)}% · Spread +${params.spreadShockBps} pb · Multiplicateurs ×${params.multiplierScale.toFixed(2)}`,
        croissancePib: params.croissanceReelleTendancielle,
        inflation: params.inflationTendancielle,
      });
      if ("error" in res) {
        setSimMsg({ err: res.error });
      } else {
        setSimMsg({ ok: "Simulation enregistrée !" });
        router.push(`/programme/${slug}/simuler/${res.budgetId}`);
      }
    });
  }

  function downloadFile(content: string, filename: string, mime: string) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    a.click();
    URL.revokeObjectURL(url);
  }

  const end = result.endYear;
  const deltaDetteVsBase = +(end.dettePctPib - end.baselineDettePctPib).toFixed(1);
  const coveragePct =
    budgetSummary.coverage.coverageRatio !== null
      ? Math.round(budgetSummary.coverage.coverageRatio * 100)
      : 0;

  return (
    <div className="space-y-6">
      <section className="card space-y-5 p-5">
        {/* En-tête + sélecteur rapide de scénario + bouton modifier le scénario */}
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="label">
              Budget &amp; Bouclage macroéconomique v3 · couverture {coveragePct} % (
              {budgetSummary.coverage.estimatedCount} chiffrées ·{" "}
              {budgetSummary.coverage.nonBudgetaryCount} réglementaires ·{" "}
              {budgetSummary.coverage.unestimatedCount} non chiffrées)
            </div>
            <h2 className="mt-1 text-lg font-semibold">
              Trajectoire Finances publiques &amp; Dette (2027–2031)
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {(["standard", "tension", "rupture_monetaire"] as MacroRegimeId[]).map(
              (rId) => (
                <button
                  key={rId}
                  type="button"
                  onClick={() => selectRegime(rId)}
                  className={`rounded-full border px-2.5 py-1 text-xs transition-colors ${
                    regime === rId
                      ? "border-encre bg-encre text-creme-50"
                      : "border-trait bg-creme-50 text-encre-soft hover:border-encre-muted"
                  }`}
                >
                  {rId === "standard"
                    ? "Standard (Euro)"
                    : rId === "tension"
                      ? "Tension (+150 pb)"
                      : "Rupture monétaire"}
                </button>
              ),
            )}
            <button
              type="button"
              onClick={() => setShowAtelier((v) => !v)}
              className={`rounded-full border px-2.5 py-1 text-xs font-medium ${
                showAtelier
                  ? "border-or-border bg-or-bg text-or"
                  : "border-trait bg-surface text-encre hover:border-encre"
              }`}
            >
              ⚙ {showAtelier ? "Masquer réglages" : "Modifier ce scénario"}
            </button>
          </div>
        </div>

        {/* 4 KPIs unifiés (sans redondance) */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-card border border-trait bg-creme-50 p-3.5">
            <div className="text-[11px] text-encre-muted">Solde statique (moy. 5 ans)</div>
            <div
              className={`mt-1 font-mono text-xl font-semibold ${
                result.staticAvgAnnualBalanceEur >= 0 ? "text-verifie" : "text-conteste"
              }`}
            >
              {fmtMd(result.staticAvgAnnualBalanceEur, true)}/an
            </div>
            <div className="mt-1 text-[11px] text-encre-soft">
              Dép. {fmtMd(budgetSummary.depenses.annualizedAvgEur)} · Rec.{" "}
              {fmtMd(budgetSummary.recettes.annualizedAvgEur)}
            </div>
            <div className="text-[11px] text-encre-muted">
              Rythme An 6+ :{" "}
              <span className="font-mono font-medium text-encre">
                {fmtMd(result.cruiseNetBalanceEur, true)}/an
              </span>
            </div>
          </div>

          <div className="rounded-card border border-trait bg-creme-50 p-3.5">
            <div className="text-[11px] text-encre-muted">Effet du bouclage macro</div>
            <div
              className={`mt-1 font-mono text-xl font-semibold ${
                result.bouclageNetEffectAvgAnnualEur >= 0 ? "text-verifie" : "text-conteste"
              }`}
            >
              {fmtMd(result.bouclageNetEffectAvgAnnualEur, true)}/an
            </div>
            <div className="mt-1 text-[11px] text-encre-soft">
              Retours fiscaux − charge d&apos;intérêts
            </div>
            <div className="text-[11px] text-encre-muted">
              Redéploiements : {fmtMd(budgetSummary.redeploiements.annualizedAvgEur)}/an
            </div>
          </div>

          <div className="rounded-card border border-trait bg-creme-50 p-3.5">
            <div className="text-[11px] text-encre-muted">Solde public / PIB (2031)</div>
            <div
              className={`mt-1 font-mono text-xl font-semibold ${
                end.deficitPctPib >= -3 ? "text-verifie" : "text-conteste"
              }`}
            >
              {end.deficitPctPib > 0 ? "+" : ""}
              {end.deficitPctPib.toFixed(1).replace(".", ",")} %
            </div>
            <div className="mt-1 text-[11px] text-encre-soft">
              Tendanciel : {end.baselineDeficitPctPib.toFixed(1)} %
            </div>
            <div className="text-[11px] text-encre-muted">
              Cône : {end.deficitPctPibMax.toFixed(1)} % à {end.deficitPctPibMin.toFixed(1)} %
            </div>
          </div>

          <div className="rounded-card border border-trait bg-creme-50 p-3.5">
            <div className="text-[11px] text-encre-muted">Dette brute / PIB (2031)</div>
            <div className="mt-1 font-mono text-xl font-semibold text-encre">
              {end.dettePctPib.toFixed(1).replace(".", ",")} %
            </div>
            <div className="mt-1 text-[11px] text-encre-soft">
              vs tendanciel ({end.baselineDettePctPib.toFixed(1)} %) :{" "}
              <span
                className={`font-mono font-medium ${
                  deltaDetteVsBase <= 0 ? "text-verifie" : "text-conteste"
                }`}
              >
                {deltaDetteVsBase > 0 ? "+" : ""}
                {deltaDetteVsBase.toFixed(1)} pt
              </span>
            </div>
            <div className="text-[11px] text-encre-muted">
              Actifs publics : {fmtMd(result.actifsPublicsCumulesEur)}
            </div>
          </div>
        </div>

        {/* Atelier Économiste dépliable (placé JUSTE AU-DESSUS du graphique pour voir l'effet en direct !) */}
        {showAtelier && (
          <div className="space-y-4 rounded-card border border-or-border bg-creme-50 p-4 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <div className="font-semibold text-encre">
                  Atelier Économiste — Personnaliser le scénario ({MACRO_REGIME_META[regime].label})
                </div>
                <p className="text-[11px] text-encre-muted">
                  Toute modification recalcule instantanément les 4 KPIs, le graphique et le
                  tableau annuel ci-dessous.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setParams(defaultMacroParamsV3(regime))}
                  className="btn px-2.5 py-1 text-[11px]"
                >
                  ↺ Réinitialiser
                </button>
                <button
                  type="button"
                  onClick={() => setShowSimForm((v) => !v)}
                  className="btn btn-primary px-2.5 py-1 text-[11px]"
                >
                  💾 Enregistrer en Simulation citoyenne
                </button>
              </div>
            </div>

            {showSimForm && (
              <div className="flex flex-wrap items-center gap-2 rounded border border-trait bg-surface p-3">
                <input
                  type="text"
                  value={simTitle}
                  onChange={(e) => setSimTitle(e.target.value)}
                  placeholder="Titre de votre simulation (ex. Scénario croissance 2 % + spread +100 pb)"
                  className="min-w-[240px] flex-1 rounded border border-trait bg-creme-50 px-2.5 py-1.5 text-xs"
                />
                <button
                  type="button"
                  disabled={savingSim}
                  onClick={handleSaveSimulation}
                  className="btn btn-primary px-3 py-1.5 text-xs"
                >
                  {savingSim ? "Enregistrement…" : "Sauvegarder"}
                </button>
                {simMsg?.err && <span className="text-conteste">{simMsg.err}</span>}
                {simMsg?.ok && <span className="text-verifie">{simMsg.ok}</span>}
              </div>
            )}

            {/* Ligne 1 : Chocs propres au scénario (directement éditables !) */}
            <div>
              <div className="label mb-2">Chocs du scénario actif</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <NumInput
                  label="Choc de spread souverain (pb)"
                  value={params.spreadShockBps}
                  step={25}
                  onChange={(v) => setParams((p) => ({ ...p, spreadShockBps: v }))}
                />
                <NumInput
                  label="Choc d'inflation exogène (pts %)"
                  value={+(params.inflationShock * 100).toFixed(2)}
                  step={0.25}
                  onChange={(v) => setParams((p) => ({ ...p, inflationShock: v / 100 }))}
                />
                <NumInput
                  label="Choc de croissance exogène (pts %)"
                  value={+(params.growthShock * 100).toFixed(2)}
                  step={0.25}
                  onChange={(v) => setParams((p) => ({ ...p, growthShock: v / 100 }))}
                />
              </div>
            </div>

            {/* Ligne 2 : Hypothèses structurelles */}
            <div>
              <div className="label mb-2">Hypothèses macroéconomiques structurelles</div>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <NumInput
                  label="Croissance tendancielle (%)"
                  value={+(params.croissanceReelleTendancielle * 100).toFixed(2)}
                  step={0.1}
                  onChange={(v) =>
                    setParams((p) => ({ ...p, croissanceReelleTendancielle: v / 100 }))
                  }
                />
                <NumInput
                  label="Inflation tendancielle (%)"
                  value={+(params.inflationTendancielle * 100).toFixed(2)}
                  step={0.1}
                  onChange={(v) =>
                    setParams((p) => ({ ...p, inflationTendancielle: v / 100 }))
                  }
                />
                <NumInput
                  label="Échelle multiplicateurs (×)"
                  value={+params.multiplierScale.toFixed(2)}
                  step={0.05}
                  onChange={(v) =>
                    setParams((p) => ({
                      ...p,
                      multiplierScale: Math.max(0.2, Math.min(2, v)),
                    }))
                  }
                />
                <NumInput
                  label="Élasticité recettes / PIB"
                  value={params.elasticiteRecettesPibNominal}
                  step={0.02}
                  onChange={(v) =>
                    setParams((p) => ({
                      ...p,
                      elasticiteRecettesPibNominal: Math.max(0.1, Math.min(0.8, v)),
                    }))
                  }
                />
                <NumInput
                  label="Maturité dette (ans)"
                  value={params.maturiteMoyenneDetteAnnees}
                  step={0.5}
                  onChange={(v) =>
                    setParams((p) => ({
                      ...p,
                      maturiteMoyenneDetteAnnees: Math.max(1, v),
                    }))
                  }
                />
                <NumInput
                  label="Part OAT indexées (%)"
                  value={+(params.partDetteIndexeeInflation * 100).toFixed(1)}
                  step={1}
                  onChange={(v) =>
                    setParams((p) => ({
                      ...p,
                      partDetteIndexeeInflation: Math.max(0, Math.min(1, v / 100)),
                    }))
                  }
                />
                <NumInput
                  label="Fuites importations (%)"
                  value={+(params.tauxFuitesImportations * 100).toFixed(0)}
                  step={2}
                  onChange={(v) =>
                    setParams((p) => ({
                      ...p,
                      tauxFuitesImportations: Math.max(0, Math.min(0.8, v / 100)),
                    }))
                  }
                />
                <NumInput
                  label="Taux OAT 10 ans base (%)"
                  value={+(params.tauxOat10AnsBase * 100).toFixed(2)}
                  step={0.1}
                  onChange={(v) =>
                    setParams((p) => ({ ...p, tauxOat10AnsBase: v / 100 }))
                  }
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-trait pt-2">
              <button
                type="button"
                onClick={() => setShowEquations((s) => !s)}
                className="text-[11px] text-encre-muted underline hover:text-encre"
              >
                {showEquations
                  ? "Masquer les équations"
                  : "Voir les 5 équations du modèle (methodologie/v3)"}
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      macroLoopToCsv(result),
                      `bouclage-macro-${regime}.csv`,
                      "text/csv;charset=utf-8",
                    )
                  }
                  className="btn px-2.5 py-1 text-[11px]"
                >
                  ⬇ CSV (Excel)
                </button>
                <button
                  type="button"
                  onClick={() =>
                    downloadFile(
                      JSON.stringify({ program: programTitle, ...result }, null, 2),
                      `bouclage-macro-${regime}.json`,
                      "application/json;charset=utf-8",
                    )
                  }
                  className="btn px-2.5 py-1 text-[11px]"
                >
                  ⬇ JSON
                </button>
              </div>
            </div>

            {showEquations && (
              <div className="space-y-1 rounded border border-trait bg-surface p-3 font-mono text-[11px] text-encre-soft">
                <div>1. Impulsion_t = Σ_c (Dép_c,t − Rec_c,t) × Mult_c,t × Scale (amortie si &gt; 2,5 % PIB)</div>
                <div>2. Croissance_t = g_tend + 0,65 × ImpulsionEff_t + ChocCroissance_t</div>
                <div>3. Inflation_t = π_tend + 0,8 × PassThrough_t + Surchauffe_t + ChocInflation_t</div>
                <div>4. RetourFiscal_t = (PIB_prog,t − PIB_base,t) × ÉlasticitéPO ({params.elasticiteRecettesPibNominal})</div>
                <div>5. Dette_t = Dette_t−1 − SoldeTotal_t + OpérationsBilan_t (maturité {params.maturiteMoyenneDetteAnnees} ans + OATi {(params.partDetteIndexeeInflation * 100).toFixed(0)} %)</div>
              </div>
            )}
          </div>
        )}

        {/* Graphique SVG trajectoire 2027–2031 avec cône d'incertitude */}
        <div className="rounded-card border border-trait bg-surface p-4">
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              {(
                [
                  ["dette", "Dette / PIB (%)"],
                  ["deficit", "Solde public / PIB (%)"],
                  ["croissance", "PIB réel & Inflation (%)"],
                ] as [ChartMode, string][]
              ).map(([m, label]) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setChartMode(m)}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium ${
                    chartMode === m
                      ? "bg-encre text-creme-50"
                      : "bg-creme-100 text-encre-soft hover:text-encre"
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-3 text-[11px] text-encre-muted">
              <span className="flex items-center gap-1">
                <span className="inline-block h-0.5 w-4 bg-encre" />{" "}
                {chartMode === "croissance" ? "PIB réel" : "Programme"}
              </span>
              <span className="flex items-center gap-1">
                <span className="inline-block h-0.5 w-4 border-t border-dashed border-encre-muted" />{" "}
                {chartMode === "croissance" ? "Inflation" : "Tendanciel"}
              </span>
              {chartMode !== "croissance" && (
                <span className="flex items-center gap-1">
                  <span className="inline-block h-2.5 w-3 rounded-sm bg-or/20" /> Cône min–max
                </span>
              )}
            </div>
          </div>

          <TrajectorySvg years={result.years} mode={chartMode} />

          <div className="mt-4 overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-trait text-[11px] text-encre-muted">
                  <th className="py-1.5 pr-3">Année</th>
                  <th className="px-2 py-1.5 text-right">Mesures (stat.)</th>
                  <th className="px-2 py-1.5 text-right">Retour fiscal</th>
                  <th className="px-2 py-1.5 text-right">Δ Intérêts</th>
                  <th className="px-2 py-1.5 text-right">PIB réel</th>
                  <th className="px-2 py-1.5 text-right">Inflation</th>
                  <th className="px-2 py-1.5 text-right">Solde / PIB</th>
                  <th className="pl-2 py-1.5 text-right">Dette / PIB</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-trait/60 font-mono">
                {result.years.map((y) => (
                  <tr key={y.calendarYear}>
                    <td className="py-1.5 pr-3 font-sans font-medium">{y.calendarYear}</td>
                    <td className="px-2 py-1.5 text-right">
                      {fmtMd(y.soldeStatiqueMesuresEur, true)}
                    </td>
                    <td className="px-2 py-1.5 text-right text-verifie">
                      {fmtMd(y.effetRetourFiscalEur, true)}
                    </td>
                    <td className="px-2 py-1.5 text-right text-conteste">
                      {y.deltaChargeInteretsEur > 0
                        ? `-${(y.deltaChargeInteretsEur / 1e9).toFixed(1).replace(".", ",")} Md€`
                        : "0,0 Md€"}
                    </td>
                    <td className="px-2 py-1.5 text-right">{y.croissanceReellePct.toFixed(1)} %</td>
                    <td className="px-2 py-1.5 text-right">{y.inflationPct.toFixed(1)} %</td>
                    <td className="px-2 py-1.5 text-right">
                      {y.deficitPctPib > 0 ? "+" : ""}
                      {y.deficitPctPib.toFixed(1)} %
                    </td>
                    <td className="pl-2 py-1.5 text-right font-semibold">
                      {y.dettePctPib.toFixed(1)} %
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Ventilation par sphère publique */}
        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          {result.bySphere.map((s) => (
            <div
              key={s.sphere}
              className={`rounded-card border p-3.5 ${
                s.goldenRuleWarning
                  ? "border-or-border bg-or-bg/30"
                  : "border-trait bg-creme-50"
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-encre">{s.label}</span>
                <span className="text-[11px] text-encre-muted">{s.measureCount} mes.</span>
              </div>
              <div
                className={`mt-1 font-mono text-base font-semibold ${
                  s.soldeAnnEur >= 0 ? "text-verifie" : "text-conteste"
                }`}
              >
                {fmtMd(s.soldeAnnEur, true)}/an
              </div>
              <div className="mt-1 flex justify-between text-[11px] text-encre-muted">
                <span>Dép. {fmtMd(s.depensesAnnEur)}</span>
                <span>Rec. {fmtMd(s.recettesAnnEur)}</span>
              </div>
              {s.goldenRuleWarning && (
                <p className="mt-1.5 text-[11px] text-or">
                  ⚠ Règle d&apos;or : dotation État requise
                </p>
              )}
            </div>
          ))}
        </div>

        {/* Alertes de cohérence macro */}
        {result.alerts.length > 0 && (
          <div className="space-y-2 rounded-card border border-trait bg-creme-100/70 p-4">
            <div className="label">Alertes de cohérence macroéconomique</div>
            <div className="space-y-2">
              {result.alerts.map((a) => (
                <div
                  key={a.id}
                  className={`rounded border px-3 py-2 text-xs ${
                    a.severity === "critical"
                      ? "border-conteste-border bg-conteste-bg/40 text-encre"
                      : a.severity === "warning"
                        ? "border-or-border bg-or-bg/30 text-encre"
                        : "border-trait bg-surface text-encre-soft"
                  }`}
                >
                  <div className="font-semibold">{a.title}</div>
                  <p className="mt-0.5 text-[11px] text-encre-soft">{a.detail}</p>
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Tableau récapitulatif des mesures point par point — ÉDITABLE INLINE */}
      <section className="card space-y-4 p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">Détail mesure par mesure ({filteredMeasures.length} affichées)</div>
            <h3 className="mt-0.5 text-base font-semibold">
              Tableau budgétaire {canEditOfficial ? "— édition directe" : ""}
            </h3>
          </div>
          {editFeedback && (
            <span className="rounded-full border border-verifie/40 bg-verifie/10 px-3 py-1 text-xs text-verifie">
              {editFeedback}
            </span>
          )}
        </div>

        {/* Filtres rapides */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(0);
            }}
            placeholder="Rechercher une mesure…"
            className="w-full rounded border border-trait bg-creme-50 px-2.5 py-1.5 text-xs sm:w-64"
          />
          <select
            value={blocFilter}
            onChange={(e) => {
              setBlocFilter(e.target.value);
              setPage(0);
            }}
            className="rounded border border-trait bg-creme-50 px-2.5 py-1.5 text-xs"
          >
            <option value="all">Tous les blocs ({blocsList.length})</option>
            {blocsList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title}
              </option>
            ))}
          </select>
          <select
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value as typeof statusFilter);
              setPage(0);
            }}
            className="rounded border border-trait bg-creme-50 px-2.5 py-1.5 text-xs"
          >
            <option value="chiffre">Chiffrées ({budgetSummary.coverage.estimatedCount})</option>
            <option value="non_chiffre">Non chiffrées ({budgetSummary.coverage.unestimatedCount})</option>
            <option value="sans_impact_budgetaire">
              Sans impact ({budgetSummary.coverage.nonBudgetaryCount})
            </option>
            <option value="all">Toutes ({inputs.length})</option>
          </select>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead>
              <tr className="border-b border-trait text-[11px] text-encre-muted">
                <th className="py-2 pr-3">Mesure &amp; Bloc</th>
                <th className="px-2 py-2">Montant &amp; Horizon</th>
                <th className="px-2 py-2">Canal / Sphère / Rythme</th>
                {canEditOfficial && <th className="pl-2 py-2 text-right">Action</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-trait/60">
              {pageSlice.map((m) => {
                const isEditing = editingId === m.measureId && editDraft !== null;
                const b = m.budget;
                return (
                  <tr key={m.measureId} className={isEditing ? "bg-creme-100/80" : ""}>
                    <td className="max-w-md py-2.5 pr-3 align-top">
                      <Link
                        href={`/programme/${slug}/mesure/${m.measureId}`}
                        className="font-medium text-encre hover:underline"
                      >
                        {m.title}
                      </Link>
                      <div className="text-[10px] text-encre-muted">{m.blocTitle}</div>
                    </td>

                    {isEditing ? (
                      <td colSpan={canEditOfficial ? 3 : 2} className="py-2.5 align-top">
                        <div className="space-y-2 rounded border border-trait bg-surface p-3">
                          <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
                            <select
                              value={editDraft.status}
                              onChange={(e) =>
                                setEditDraft({
                                  ...editDraft,
                                  status: e.target.value as MeasureBudgetV2["status"],
                                })
                              }
                              className="rounded border border-trait bg-creme-50 px-2 py-1 text-xs"
                            >
                              <option value="chiffre">Chiffrée</option>
                              <option value="sans_impact_budgetaire">Sans impact (0 €)</option>
                              <option value="non_chiffre">Non chiffrable</option>
                            </select>

                            {editDraft.status === "chiffre" && (
                              <>
                                <select
                                  value={editDraft.kind}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      kind: e.target.value as BudgetKind,
                                    })
                                  }
                                  className="rounded border border-trait bg-creme-50 px-2 py-1 text-xs"
                                >
                                  {BUDGET_KINDS.map((k) => (
                                    <option key={k} value={k}>
                                      {k === "depense"
                                        ? "Dépense"
                                        : k === "recette"
                                          ? "Recette / Éco."
                                          : "Redéploiement"}
                                    </option>
                                  ))}
                                </select>
                                <input
                                  type="number"
                                  step="any"
                                  min="0"
                                  value={editDraft.amount}
                                  onChange={(e) =>
                                    setEditDraft({ ...editDraft, amount: e.target.value })
                                  }
                                  className="rounded border border-trait bg-creme-50 px-2 py-1 font-mono text-xs"
                                />
                                <select
                                  value={editDraft.unit}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      unit: e.target.value as BudgetDisplayUnit,
                                    })
                                  }
                                  className="rounded border border-trait bg-creme-50 px-2 py-1 text-xs"
                                >
                                  {BUDGET_DISPLAY_UNITS.map((u) => (
                                    <option key={u} value={u}>
                                      {u}
                                    </option>
                                  ))}
                                </select>
                                <select
                                  value={editDraft.horizon}
                                  onChange={(e) =>
                                    setEditDraft({
                                      ...editDraft,
                                      horizon: e.target.value as BudgetHorizon,
                                    })
                                  }
                                  className="rounded border border-trait bg-creme-50 px-2 py-1 text-xs"
                                >
                                  {BUDGET_HORIZONS.map((h) => (
                                    <option key={h} value={h}>
                                      {h}
                                    </option>
                                  ))}
                                </select>
                              </>
                            )}
                          </div>

                          {editDraft.status === "chiffre" && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                              <select
                                value={editDraft.macroChannel}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    macroChannel: e.target.value as MacroChannel | "",
                                  })
                                }
                                className="rounded border border-trait bg-creme-50 px-2 py-1 text-xs"
                              >
                                <option value="">Canal auto</option>
                                {MACRO_CHANNELS.map((c) => (
                                  <option key={c} value={c}>
                                    {c.replaceAll("_", " ")}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editDraft.sphere}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    sphere: e.target.value as PublicSphere | "",
                                  })
                                }
                                className="rounded border border-trait bg-creme-50 px-2 py-1 text-xs"
                              >
                                <option value="">Sphère auto</option>
                                {PUBLIC_SPHERES.map((s) => (
                                  <option key={s} value={s}>
                                    {s}
                                  </option>
                                ))}
                              </select>
                              <select
                                value={editDraft.rampUp}
                                onChange={(e) =>
                                  setEditDraft({
                                    ...editDraft,
                                    rampUp: e.target.value as RampUpProfile | "",
                                  })
                                }
                                className="rounded border border-trait bg-creme-50 px-2 py-1 text-xs"
                              >
                                <option value="">Rythme immédiat</option>
                                {RAMP_UP_PROFILES.map((r) => (
                                  <option key={r} value={r}>
                                    {r.replaceAll("_", " ")}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}

                          <div className="flex flex-wrap items-center justify-end gap-2">
                            <button
                              type="button"
                              onClick={() => setEditingId(null)}
                              className="btn px-2.5 py-1 text-xs"
                            >
                              Annuler
                            </button>
                            <button
                              type="button"
                              disabled={savingMeasure}
                              onClick={() => commitInlineEdit(m.measureId)}
                              className="btn btn-primary px-3 py-1 text-xs"
                            >
                              {savingMeasure ? "Enregistrement…" : "✓ Enregistrer"}
                            </button>
                          </div>
                        </div>
                      </td>
                    ) : (
                      <>
                        <td className="whitespace-nowrap px-2 py-2.5 align-top font-mono">
                          {b.status === "chiffre" ? (
                            <span
                              className={
                                b.kind === "recette"
                                  ? "text-verifie"
                                  : b.kind === "depense"
                                    ? "text-conteste"
                                    : "text-encre-soft"
                              }
                            >
                              {b.kind === "recette" ? "+" : b.kind === "depense" ? "−" : "⇄"}{" "}
                              {formatEur(b.amountEur, b.displayUnit)}
                              {b.horizon === "annuel"
                                ? "/an"
                                : b.horizon === "mandat"
                                  ? " (5a)"
                                  : ` (A${b.yearOffset ?? 1})`}
                            </span>
                          ) : b.status === "sans_impact_budgetaire" ? (
                            <span className="text-encre-muted">0 € (réglem.)</span>
                          ) : (
                            <span className="text-or">Non chiffré</span>
                          )}
                        </td>
                        <td className="px-2 py-2.5 align-top text-[11px] text-encre-muted">
                          {b.status === "chiffre" ? (
                            <div className="flex flex-wrap gap-1">
                              {b.macroChannel && (
                                <span className="rounded bg-creme-200 px-1.5 py-0.5 text-encre-soft">
                                  {b.macroChannel.replaceAll("_", " ")}
                                </span>
                              )}
                              {b.sphere && (
                                <span className="rounded border border-trait px-1.5 py-0.5">
                                  {b.sphere}
                                </span>
                              )}
                              {b.rampUp && b.rampUp !== "immediat" && (
                                <span className="rounded border border-trait px-1.5 py-0.5">
                                  {b.rampUp.replaceAll("_", " ")}
                                </span>
                              )}
                            </div>
                          ) : (
                            "—"
                          )}
                        </td>
                        {canEditOfficial && (
                          <td className="pl-2 py-2.5 text-right align-top">
                            <button
                              type="button"
                              onClick={() => startEdit(m)}
                              className="btn px-2 py-0.5 text-[11px]"
                            >
                              ✎ Modifier
                            </button>
                          </td>
                        )}
                      </>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-trait pt-3 text-xs text-encre-muted">
            <span>
              Page {safePage + 1} / {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                disabled={safePage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
                className="btn px-2.5 py-1 text-xs disabled:opacity-40"
              >
                ← Précédent
              </button>
              <button
                type="button"
                disabled={safePage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
                className="btn px-2.5 py-1 text-xs disabled:opacity-40"
              >
                Suivant →
              </button>
            </div>
          </div>
        )}
      </section>
    </div>
  );
}

function NumInput({
  label,
  value,
  step,
  onChange,
}: {
  label: string;
  value: number;
  step: number;
  onChange: (v: number) => void;
}) {
  return (
    <label className="block space-y-1">
      <span className="text-[11px] text-encre-muted">{label}</span>
      <input
        type="number"
        step={step}
        value={value}
        onChange={(e) => {
          const n = Number(e.target.value);
          if (Number.isFinite(n)) onChange(n);
        }}
        className="w-full rounded border border-trait bg-surface px-2 py-1 font-mono text-xs"
      />
    </label>
  );
}

function TrajectorySvg({
  years,
  mode,
}: {
  years: import("@/lib/chiffrage/v3").MacroYearPointV3[];
  mode: ChartMode;
}) {
  const W = 640;
  const H = 190;
  const padL = 44;
  const padR = 16;
  const padT = 16;
  const padB = 26;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;

  const seriesProg = years.map((y) =>
    mode === "dette"
      ? y.dettePctPib
      : mode === "deficit"
        ? y.deficitPctPib
        : y.croissanceReellePct,
  );
  const seriesBase = years.map((y) =>
    mode === "dette"
      ? y.baselineDettePctPib
      : mode === "deficit"
        ? y.baselineDeficitPctPib
        : y.inflationPct,
  );
  const seriesMin = years.map((y) =>
    mode === "dette"
      ? y.dettePctPibMin
      : mode === "deficit"
        ? y.deficitPctPibMin
        : y.croissanceReellePct,
  );
  const seriesMax = years.map((y) =>
    mode === "dette"
      ? y.dettePctPibMax
      : mode === "deficit"
        ? y.deficitPctPibMax
        : y.inflationPct,
  );

  const allVals = [...seriesProg, ...seriesBase, ...seriesMin, ...seriesMax];
  const rawMin = Math.min(...allVals);
  const rawMax = Math.max(...allVals);
  const span = Math.max(1, rawMax - rawMin);
  const yMin = rawMin - span * 0.12;
  const yMax = rawMax + span * 0.12;

  const xAt = (i: number) =>
    padL + (years.length > 1 ? (i / (years.length - 1)) * plotW : plotW / 2);
  const yAt = (v: number) => padT + ((yMax - v) / (yMax - yMin)) * plotH;

  const toPath = (arr: number[]) =>
    arr.map((v, i) => `${i === 0 ? "M" : "L"} ${xAt(i).toFixed(1)} ${yAt(v).toFixed(1)}`).join(" ");

  const conePoints =
    mode !== "croissance"
      ? [
          ...seriesMin.map((v, i) => `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`),
          ...seriesMax
            .slice()
            .reverse()
            .map((v, idx) => {
              const i = years.length - 1 - idx;
              return `${xAt(i).toFixed(1)},${yAt(v).toFixed(1)}`;
            }),
        ].join(" ")
      : "";

  const ticks = [yMin, (yMin + yMax) / 2, yMax];

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      className="h-48 w-full overflow-visible"
      role="img"
      aria-label="Trajectoire macroéconomique 2027-2031"
    >
      {ticks.map((tv, idx) => (
        <g key={idx}>
          <line
            x1={padL}
            y1={yAt(tv)}
            x2={W - padR}
            y2={yAt(tv)}
            stroke="currentColor"
            strokeOpacity={0.12}
          />
          <text
            x={padL - 6}
            y={yAt(tv) + 3}
            textAnchor="end"
            fontSize={10}
            fill="currentColor"
            opacity={0.6}
          >
            {tv.toFixed(1)}%
          </text>
        </g>
      ))}

      {conePoints && (
        <polygon points={conePoints} fill="#c08420" fillOpacity={0.14} />
      )}

      <path
        d={toPath(seriesBase)}
        fill="none"
        stroke="currentColor"
        strokeOpacity={0.45}
        strokeWidth={1.75}
        strokeDasharray="4 4"
      />
      <path
        d={toPath(seriesProg)}
        fill="none"
        stroke="currentColor"
        strokeWidth={2.25}
      />

      {years.map((y, i) => (
        <g key={y.calendarYear}>
          <circle cx={xAt(i)} cy={yAt(seriesProg[i])} r={3.5} fill="currentColor" />
          <text
            x={xAt(i)}
            y={H - 6}
            textAnchor="middle"
            fontSize={10}
            fill="currentColor"
            opacity={0.7}
          >
            {y.calendarYear}
          </text>
        </g>
      ))}
    </svg>
  );
}
