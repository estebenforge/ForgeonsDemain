"use client";

import { useMemo, useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { CitizenBudget, CitizenBudgetRole, CitizenMeasureOverride, EcoRating, MacroBudget } from "@/types";
import type { MeasureContext } from "@/lib/derived";
import {
  saveOverridesAction,
  saveCitizenMacroAction,
  deleteCitizenBudgetAction,
  addMemberAction,
  removeMemberAction,
} from "@/app/(public)/programme/[slug]/simuler/actions";
import { computeMacroBudget, DEFAULT_MACRO } from "@/lib/chiffrage/macro";

const ECO_RATINGS: EcoRating[] = ["+++", "++", "+", "n/a", "-", "--", "---"];
const ECO_POINTS: Record<EcoRating, number> = {
  "+++": 3, "++": 2, "+": 1, "n/a": 0, "-": -1, "--": -2, "---": -3,
};
const ECO_COLORS: Record<EcoRating, string> = {
  "+++": "bg-capital-biodiv text-white border-capital-biodiv",
  "++": "bg-capital-biodiv/70 text-encre border-capital-biodiv/70",
  "+": "bg-capital-biodiv/30 text-encre border-capital-biodiv/30",
  "n/a": "bg-creme-200 text-encre-muted border-trait",
  "-": "bg-conteste/20 text-encre border-conteste/20",
  "--": "bg-conteste/50 text-white border-conteste/50",
  "---": "bg-conteste text-white border-conteste",
};

const UNITES = ["€", "k€", "M€", "Md€"] as const;
const PERIODES = [1, 2, 3, 5, 10];

function fmt(n: number) { return n.toLocaleString("fr-FR", { maximumFractionDigits: 2 }); }
function signe(n: number) { return (n > 0 ? "+ " : n < 0 ? "− " : "") + fmt(Math.abs(n)); }

export function CitizenBudgetEditor({
  budget,
  program,
  measures,
  programMacro,
  myRole,
  members,
  allUsers,
}: {
  budget: CitizenBudget;
  program: { id: string; title: string; slug: string };
  measures: MeasureContext[];
  programMacro: MacroBudget;
  myRole: CitizenBudgetRole | null;
  members: { userId: string; role: CitizenBudgetRole }[];
  allUsers: { id: string; name: string; email: string }[];
}) {
  const router = useRouter();
  const canEdit = myRole === "proprietaire" || myRole === "contributeur";

  // Overrides locaux (état intermédiaire avant sauvegarde)
  const [overrides, setOverrides] = useState<Record<string, CitizenMeasureOverride>>(
    budget.overrides,
  );
  const [macro, setMacro] = useState<MacroBudget>(budget.macro ?? programMacro);
  const [dirty, setDirty] = useState(false);
  const [saving, startSave] = useTransition();
  const [deleting, startDelete] = useTransition();
  const [saved, setSaved] = useState(false);

  // Macro panel
  const [editMacro, setEditMacro] = useState(false);
  const [savingMacro, startSaveMacro] = useTransition();

  // Membres
  const [memberEmail, setMemberEmail] = useState("");
  const [memberError, setMemberError] = useState("");
  const [addingMember, startAddMember] = useTransition();

  function setOverride(measureId: string, patch: Partial<CitizenMeasureOverride>) {
    setOverrides((prev) => ({ ...prev, [measureId]: { ...prev[measureId], ...patch } }));
    setDirty(true);
    setSaved(false);
  }

  function saveAll() {
    startSave(async () => {
      const res = await saveOverridesAction({
        budgetId: budget.id,
        programSlug: program.slug,
        overrides,
      });
      if (res.ok) { setSaved(true); setDirty(false); }
    });
  }

  function saveMacro() {
    startSaveMacro(async () => {
      await saveCitizenMacroAction({ budgetId: budget.id, programSlug: program.slug, macro });
      setEditMacro(false);
    });
  }

  function deleteSimulation() {
    if (!confirm("Supprimer cette simulation définitivement ?")) return;
    startDelete(async () => {
      await deleteCitizenBudgetAction({ budgetId: budget.id, programSlug: program.slug });
      router.push(`/programme/${program.slug}/simuler`);
    });
  }

  // Calcul des totaux citoyens
  const totals = useMemo(() => {
    let budgetSum = 0;
    let officialSum = 0;
    let ecoScore = 0;
    let ecoCount = 0;
    let budgetCount = 0;
    let co2Sum = 0;
    let solsSum = 0;
    let eauSum = 0;
    for (const mc of measures) {
      const id = mc.measure.id;
      const ov = overrides[id];
      const officialBudget = mc.measure.costing.budget.value ?? 0;
      officialSum += officialBudget;
      if (ov?.budgetValue !== undefined) {
        budgetSum += ov.budgetValue;
        budgetCount++;
      }
      if (ov?.ecoRating) {
        ecoScore += ECO_POINTS[ov.ecoRating];
        ecoCount++;
      }
      co2Sum += ov?.co2Value ?? mc.measure.costing.co2.value ?? 0;
      solsSum += ov?.solsValue ?? mc.measure.costing.sols.value ?? 0;
      eauSum += ov?.eauValue ?? mc.measure.costing.eau.value ?? 0;
    }
    const maxEco = ecoCount * 3;
    return { budgetSum, officialSum, ecoScore, ecoCount, budgetCount, maxEco, co2Sum, solsSum, eauSum };
  }, [overrides, measures]);

  // Calcul macro citoyen
  const naiveCitizen = useMemo(() => {
    let budgetAn = 0;
    let co2An = 0;
    let countBudget = 0;
    let countCo2 = 0;
    for (const mc of measures) {
      const id = mc.measure.id;
      const ov = overrides[id];
      const bv = ov?.budgetValue ?? mc.measure.costing.budget.value;
      const cv = mc.measure.costing.co2.value ?? 0;
      if (typeof bv === "number" && !isNaN(bv)) { budgetAn += bv; if (bv !== 0) countBudget++; }
      if (cv !== 0) { co2An += cv; countCo2++; }
    }
    return { budgetAn, co2An, countBudget, countCo2, total: measures.length };
  }, [overrides, measures]);

  const macroResult = useMemo(() => computeMacroBudget(naiveCitizen, macro), [naiveCitizen, macro]);

  // Grouper les mesures par bloc
  const byBloc = useMemo(() => {
    const map = new Map<string, { title: string; measures: MeasureContext[] }>();
    for (const mc of measures) {
      const existing = map.get(mc.bloc.id);
      if (existing) existing.measures.push(mc);
      else map.set(mc.bloc.id, { title: mc.bloc.title, measures: [mc] });
    }
    return Array.from(map.values());
  }, [measures]);

  const memberUsers = members.map((m) => ({
    ...m,
    user: allUsers.find((u) => u.id === m.userId),
  }));

  return (
    <div className="space-y-6">
      {/* En-tête */}
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold">{budget.title}</h1>
          {budget.description && (
            <p className="mt-1 text-sm text-encre-muted">{budget.description}</p>
          )}
          <div className="mt-1 text-xs text-encre-ghost">
            Simulation citoyenne · {program.title} ·{" "}
            {myRole ? `Vous êtes ${myRole === "proprietaire" ? "propriétaire" : "contributeur"}` : "Lecture seule"}
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          {canEdit && dirty && (
            <button
              onClick={saveAll}
              disabled={saving}
              className="btn btn-primary px-4 py-2 text-sm"
            >
              {saving ? "Sauvegarde…" : "Enregistrer mes évaluations"}
            </button>
          )}
          {saved && !dirty && (
            <span className="self-center text-sm text-verifie">✓ Enregistré</span>
          )}
          {myRole === "proprietaire" && (
            <button
              onClick={deleteSimulation}
              disabled={deleting}
              className="btn border-conteste-border bg-conteste-bg px-3 py-2 text-sm text-conteste"
            >
              {deleting ? "Suppression…" : "Supprimer"}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        {/* Liste des mesures */}
        <div className="space-y-8">
          {byBloc.map(({ title: blocTitle, measures: blocMeasures }) => (
            <section key={blocTitle}>
              <div className="label mb-3 border-b border-trait pb-2">{blocTitle}</div>
              <div className="space-y-3">
                {blocMeasures.map((mc) => {
                  const id = mc.measure.id;
                  const ov = overrides[id] ?? {};
                  return (
                    <MeasureRow
                      key={id}
                      mc={mc}
                      override={ov}
                      canEdit={canEdit}
                      unite={macro.unite}
                      onChangeBudget={(v, d) =>
                        setOverride(id, { budgetValue: v, budgetDisplay: d })
                      }
                      onChangeEco={(r) => setOverride(id, { ecoRating: r })}
                      onChangeCo2={(v) => setOverride(id, { co2Value: v })}
                      onChangeSols={(v) => setOverride(id, { solsValue: v })}
                      onChangeEau={(v) => setOverride(id, { eauValue: v })}
                    />
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {/* Panneau latéral */}
        <aside className="space-y-4">
          {/* Synthèse */}
          <div className="card p-4">
            <div className="label mb-3">Synthèse citoyenne</div>
            <div className="space-y-2 text-sm">
              <Row label="Mesures évaluées (€)" val={`${totals.budgetCount} / ${measures.length}`} />
              <Row label={`Somme citoyenne (${macro.unite}/an)`} val={signe(totals.budgetSum)} accent />
              <Row label={`Somme officielle (${macro.unite}/an)`} val={signe(totals.officialSum)} />
              <div className="border-t border-trait pt-2" />
              <Row label="Mesures notées (éco)" val={`${totals.ecoCount} / ${measures.length}`} />
              <Row
                label="Score écologique"
                val={`${totals.ecoScore > 0 ? "+" : ""}${totals.ecoScore} pts / ${totals.maxEco} max`}
                accent
              />
              <div className="border-t border-trait pt-2" />
              <div className="label text-[10px]">Capitaux écologiques (cumul citoyens)</div>
              <Row label="CO₂ (t eq/an)" val={`${signe(totals.co2Sum)} t`} />
              <Row label="Sols (m²/an)" val={`${signe(totals.solsSum)} m²`} />
              <Row label="Eau (m³/an)" val={`${signe(totals.eauSum)} m³`} />
            </div>
          </div>

          {/* Macro-budget citoyen */}
          <div className="card p-4">
            <div className="flex items-center justify-between">
              <div className="label">Macro-budget citoyen</div>
              {canEdit && !editMacro && (
                <button className="btn px-2 py-1 text-xs" onClick={() => setEditMacro(true)}>
                  ✎ Modifier
                </button>
              )}
            </div>
            {!editMacro ? (
              <div className="mt-3 space-y-1 text-sm text-encre-soft">
                <div>Solde annuel · <b>{signe(macroResult.soldeAn)} {macro.unite}</b></div>
                <div>Solde projeté · <b>{signe(macroResult.soldeProj)} {macro.unite}</b> sur {macro.periodeAnnees} an{macro.periodeAnnees > 1 ? "s" : ""}</div>
                <div>CO₂ · <b>{signe(macroResult.co2An)} t eq/an</b></div>
                <div className="pt-2 text-xs text-encre-ghost">
                  Inflation {(macro.inflation * 100).toFixed(1)} % · Croissance {(macro.croissance * 100).toFixed(1)} %
                </div>
              </div>
            ) : (
              <div className="mt-3 space-y-3 text-sm">
                <MacroField label={`Dépenses (${macro.unite}/an)`}>
                  <input type="number" className="field" value={macro.depensesReference}
                    onChange={(e) => setMacro((m) => ({ ...m, depensesReference: Number(e.target.value) }))} />
                </MacroField>
                <MacroField label={`Recettes (${macro.unite}/an)`}>
                  <input type="number" className="field" value={macro.recettesReference}
                    onChange={(e) => setMacro((m) => ({ ...m, recettesReference: Number(e.target.value) }))} />
                </MacroField>
                <div className="grid grid-cols-2 gap-2">
                  <MacroField label="Inflation %/an">
                    <input type="number" step="0.1" className="field"
                      value={+(macro.inflation * 100).toFixed(2)}
                      onChange={(e) => setMacro((m) => ({ ...m, inflation: Number(e.target.value) / 100 }))} />
                  </MacroField>
                  <MacroField label="Croissance %/an">
                    <input type="number" step="0.1" className="field"
                      value={+(macro.croissance * 100).toFixed(2)}
                      onChange={(e) => setMacro((m) => ({ ...m, croissance: Number(e.target.value) / 100 }))} />
                  </MacroField>
                  <MacroField label="Période">
                    <select className="field" value={macro.periodeAnnees}
                      onChange={(e) => setMacro((m) => ({ ...m, periodeAnnees: Number(e.target.value) }))}>
                      {PERIODES.map((p) => <option key={p} value={p}>{p} an{p > 1 ? "s" : ""}</option>)}
                    </select>
                  </MacroField>
                  <MacroField label="Unité">
                    <select className="field" value={macro.unite}
                      onChange={(e) => setMacro((m) => ({ ...m, unite: e.target.value as MacroBudget["unite"] }))}>
                      {UNITES.map((u) => <option key={u} value={u}>{u}</option>)}
                    </select>
                  </MacroField>
                </div>
                <div className="flex justify-end gap-2">
                  <button className="btn px-3 py-1.5 text-xs" onClick={() => { setMacro(budget.macro ?? programMacro); setEditMacro(false); }}>Annuler</button>
                  <button className="btn btn-primary px-3 py-1.5 text-xs" onClick={saveMacro} disabled={savingMacro}>
                    {savingMacro ? "…" : "Enregistrer"}
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Membres (propriétaire uniquement) */}
          {myRole === "proprietaire" && (
            <div className="card p-4">
              <div className="label mb-3">Membres</div>
              <div className="space-y-2">
                {memberUsers.map((m) => (
                  <div key={m.userId} className="flex items-center justify-between gap-2 text-sm">
                    <span>{m.user?.name ?? m.userId} <span className="text-xs text-encre-ghost">({m.role})</span></span>
                    {m.role !== "proprietaire" && (
                      <button
                        className="text-xs text-conteste hover:underline"
                        onClick={() => {
                          startAddMember(async () => {
                            await removeMemberAction({ budgetId: budget.id, programSlug: program.slug, memberId: m.userId });
                          });
                        }}
                      >
                        Retirer
                      </button>
                    )}
                  </div>
                ))}
              </div>
              <div className="mt-3 border-t border-trait pt-3">
                <div className="label mb-1 text-xs">Ajouter un contributeur</div>
                <div className="flex gap-2">
                  <input
                    type="email"
                    placeholder="e-mail du compte"
                    className="field flex-1 text-xs"
                    value={memberEmail}
                    onChange={(e) => { setMemberEmail(e.target.value); setMemberError(""); }}
                  />
                  <button
                    className="btn px-2 py-1 text-xs"
                    disabled={addingMember || !memberEmail}
                    onClick={() => {
                      startAddMember(async () => {
                        const res = await addMemberAction({ budgetId: budget.id, programSlug: program.slug, userEmail: memberEmail });
                        if (res.ok) setMemberEmail("");
                        else setMemberError(res.error);
                      });
                    }}
                  >
                    +
                  </button>
                </div>
                {memberError && <p className="mt-1 text-xs text-conteste">{memberError}</p>}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function MeasureRow({
  mc,
  override,
  canEdit,
  unite,
  onChangeBudget,
  onChangeEco,
  onChangeCo2,
  onChangeSols,
  onChangeEau,
}: {
  mc: MeasureContext;
  override: CitizenMeasureOverride;
  canEdit: boolean;
  unite: string;
  onChangeBudget: (v: number | undefined, display: string) => void;
  onChangeEco: (r: EcoRating | undefined) => void;
  onChangeCo2: (v: number | undefined) => void;
  onChangeSols: (v: number | undefined) => void;
  onChangeEau: (v: number | undefined) => void;
}) {
  const { measure, isKey } = mc;
  const officialBudget = measure.costing.budget.display;
  const hasOverrideBudget = override.budgetValue !== undefined;

  return (
    <div className={`rounded-card border p-3 ${isKey ? "border-or-border bg-or-bg/30" : "border-trait bg-surface"}`}>
      <div className="flex items-center gap-1.5">
        {isKey && <span className="text-or text-sm">★</span>}
        <span className="text-sm font-medium leading-snug">{measure.title}</span>
      </div>

      <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {/* Budget */}
        <div>
          <div className="label mb-1.5 text-[10px]">Budget ({unite}/an)</div>
          <div className="text-xs text-encre-ghost">Officiel : {officialBudget}</div>
          {canEdit ? (
            <div className="mt-1.5 flex items-center gap-1">
              <input
                type="number"
                className="field w-full text-sm"
                placeholder={`Ma valeur (${unite})`}
                value={hasOverrideBudget ? override.budgetValue : ""}
                onChange={(e) => {
                  const v = e.target.value === "" ? undefined : Number(e.target.value);
                  onChangeBudget(v, v !== undefined ? `${v > 0 ? "+ " : v < 0 ? "− " : ""}${Math.abs(v)} ${unite}` : "");
                }}
              />
              {hasOverrideBudget && (
                <button className="text-xs text-encre-ghost hover:text-conteste" title="Effacer" onClick={() => onChangeBudget(undefined, "")}>✕</button>
              )}
            </div>
          ) : (
            hasOverrideBudget && (
              <div className="mt-1 text-sm font-medium">
                {override.budgetDisplay || `${override.budgetValue} ${unite}`}
              </div>
            )
          )}
        </div>

        {/* Notation écologique qualitative */}
        <div>
          <div className="label mb-1.5 text-[10px]">Note écologique</div>
          <div className="flex flex-wrap gap-1">
            {ECO_RATINGS.map((r) => {
              const selected = override.ecoRating === r;
              return (
                <button
                  key={r}
                  disabled={!canEdit}
                  onClick={() => onChangeEco(selected ? undefined : r)}
                  className={`rounded border px-2 py-0.5 text-xs font-mono transition-opacity ${
                    selected ? ECO_COLORS[r] : "border-trait bg-creme-100 text-encre-muted hover:border-encre-muted"
                  } ${!canEdit ? "cursor-default opacity-80" : "cursor-pointer"}`}
                >
                  {r}
                </button>
              );
            })}
          </div>
          {override.ecoRating && (
            <div className="mt-1 text-xs text-encre-ghost">
              {ECO_POINTS[override.ecoRating] > 0 ? "+" : ""}{ECO_POINTS[override.ecoRating]} pt
            </div>
          )}
        </div>
      </div>

      {/* Capitaux écologiques numériques */}
      <div className="mt-3 grid grid-cols-3 gap-2">
        <EcoCapField
          label="CO₂ (t eq/an)"
          official={measure.costing.co2.display}
          value={override.co2Value}
          color="text-capital-co2"
          canEdit={canEdit}
          onChange={onChangeCo2}
        />
        <EcoCapField
          label="Sols (m²/an)"
          official={measure.costing.sols.display}
          value={override.solsValue}
          color="text-capital-sols"
          canEdit={canEdit}
          onChange={onChangeSols}
        />
        <EcoCapField
          label="Eau (m³/an)"
          official={measure.costing.eau.display}
          value={override.eauValue}
          color="text-capital-eau"
          canEdit={canEdit}
          onChange={onChangeEau}
        />
      </div>
    </div>
  );
}

function EcoCapField({
  label,
  official,
  value,
  color,
  canEdit,
  onChange,
}: {
  label: string;
  official: string;
  value: number | undefined;
  color: string;
  canEdit: boolean;
  onChange: (v: number | undefined) => void;
}) {
  return (
    <div>
      <div className={`label mb-0.5 text-[9px] ${color}`}>{label}</div>
      <div className="text-[10px] text-encre-ghost truncate" title={`Officiel : ${official}`}>
        ≡ {official}
      </div>
      {canEdit ? (
        <input
          type="number"
          className="field mt-1 w-full text-xs"
          placeholder="Ma valeur"
          value={value ?? ""}
          onChange={(e) => onChange(e.target.value === "" ? undefined : Number(e.target.value))}
        />
      ) : (
        value !== undefined && <div className={`mt-1 text-xs font-medium tabular-nums ${color}`}>{signe(value)}</div>
      )}
    </div>
  );
}

function Row({ label, val, accent }: { label: string; val: string; accent?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <span className="text-encre-muted">{label}</span>
      <span className={`font-mono text-sm font-medium ${accent ? "text-encre" : "text-encre-soft"}`}>{val}</span>
    </div>
  );
}

function MacroField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-0.5 text-xs">{label}</div>
      {children}
    </div>
  );
}
