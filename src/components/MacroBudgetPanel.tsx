"use client";

import { useEffect, useMemo, useState, useTransition } from "react";
import type { BudgetUnite, MacroBudget } from "@/types";
import { computeMacroBudget, type NaiveSums } from "@/lib/chiffrage/macro";
import { saveMacroBudgetAction } from "@/app/(app)/editeur/[programId]/actions";

const UNITES: BudgetUnite[] = ["€", "k€", "M€", "Md€"];
const PERIODES = [1, 2, 3, 5, 10];

function fmt(n: number): string {
  return n.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}
function signe(n: number): string {
  return (n > 0 ? "+ " : n < 0 ? "− " : "") + fmt(Math.abs(n));
}

// Page Budget = MACRO-BUDGET éditable. Somme bête des mesures (€ + CO₂) combinée à
// une base de référence et à de grands paramètres (inflation, croissance), projetée
// sur une période et une unité choisies. Recalcul en direct côté client ; sauvegarde
// réservée au propriétaire/collaborateur (rôle résolu via /api/my-role).
export function MacroBudgetPanel({
  slug,
  programId,
  naive,
  initial,
}: {
  slug: string;
  programId: string;
  naive: NaiveSums;
  initial: MacroBudget;
}) {
  const [macro, setMacro] = useState<MacroBudget>(initial);
  const [canEdit, setCanEdit] = useState(false);
  const [editing, setEditing] = useState(false);
  const [saved, setSaved] = useState(false);
  const [pending, startTransition] = useTransition();

  useEffect(() => {
    fetch(`/api/my-role?programId=${encodeURIComponent(programId)}`)
      .then((r) => r.json())
      .then((d) => setCanEdit(d?.role === "proprietaire" || d?.role === "collaborateur"))
      .catch(() => setCanEdit(false));
  }, [programId]);

  const r = useMemo(() => computeMacroBudget(naive, macro), [naive, macro]);
  const maxAbs = Math.max(...r.trajectoire.map((t) => Math.abs(t.solde)), 1);
  const u = macro.unite;

  function set<K extends keyof MacroBudget>(k: K, v: MacroBudget[K]) {
    setMacro((m) => ({ ...m, [k]: v }));
    setSaved(false);
  }

  function save() {
    startTransition(async () => {
      await saveMacroBudgetAction({ programId, slug, macroBudget: macro });
      setSaved(true);
      setEditing(false);
    });
  }

  const tuiles = [
    { label: `Somme bête des mesures (${u}/an)`, value: signe(r.sommeMesuresAn), sub: `${naive.countBudget} mesures chiffrées / ${naive.total}` },
    { label: `Solde annuel (${u}/an)`, value: signe(r.soldeAn), sub: "recettes − dépenses + mesures", highlight: true },
    { label: `Solde projeté · ${r.periodeAnnees} an${r.periodeAnnees > 1 ? "s" : ""} (${u})`, value: signe(r.soldeProj), sub: "cumul sur la période", highlight: true },
    { label: "CO₂ des mesures (t eq/an)", value: signe(r.co2An), sub: `sur ${r.periodeAnnees} an${r.periodeAnnees > 1 ? "s" : ""} : ${signe(r.co2Proj)} t · jamais converti en €` },
  ];

  return (
    <div className="space-y-6">
      <div className="rounded-card border border-trait bg-creme-100 px-4 py-3 text-sm text-encre-soft">
        <span className="label mr-2">Macro-budget</span>
        Somme indicative des mesures + base de référence + paramètres, projetée sur une
        période. Modèle simple et déterministe — le CO₂ est compté à part, jamais fusionné
        avec les euros.
      </div>

      {/* Tuiles de synthèse */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {tuiles.map((t) => (
          <div key={t.label} className={`card p-5 ${t.highlight ? "border-encre-muted" : ""}`}>
            <div className="label">{t.label}</div>
            <div className="mt-2 text-2xl font-semibold tabular-nums">{t.value}</div>
            <div className="mt-1 text-[11px] text-encre-muted">{t.sub}</div>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
        {/* Trajectoire */}
        <div className="card p-5">
          <div className="label">Solde par année · ({u})</div>
          <div className="mt-4 flex h-40 items-end gap-3">
            {r.trajectoire.map((t) => {
              const height = (Math.abs(t.solde) / maxAbs) * 100;
              const negative = t.solde < 0;
              return (
                <div key={t.annee} className="flex flex-1 flex-col items-center gap-1">
                  <div className="flex h-32 w-full items-end justify-center">
                    <div
                      className={`w-8 rounded-t ${negative ? "bg-conteste" : "bg-capital-biodiv"}`}
                      style={{ height: `${Math.max(height, 4)}%` }}
                      title={signe(t.solde)}
                    />
                  </div>
                  <span className="text-[11px] text-encre-muted">A{t.annee}</span>
                </div>
              );
            })}
          </div>
          <p className="mt-2 text-xs text-encre-muted">
            Recettes croissent de {(macro.croissance * 100).toFixed(1)} %/an, dépenses de{" "}
            {(macro.inflation * 100).toFixed(1)} %/an ; les mesures sont ajoutées à
            l&apos;identique chaque année (somme bête).
          </p>
        </div>

        {/* Paramètres (lecture ou édition) */}
        <aside className="card p-5">
          <div className="flex items-center justify-between">
            <div className="label">Paramètres</div>
            {canEdit && !editing && (
              <button className="btn px-2 py-1 text-xs" onClick={() => setEditing(true)}>
                ✎ Modifier
              </button>
            )}
          </div>

          {!editing ? (
            <ul className="mt-3 space-y-1.5 text-sm text-encre-soft">
              <li>Dépenses de référence · <b>{fmt(macro.depensesReference)} {u}/an</b></li>
              <li>Recettes de référence · <b>{fmt(macro.recettesReference)} {u}/an</b></li>
              <li>Inflation · <b>{(macro.inflation * 100).toFixed(1)} %/an</b></li>
              <li>Croissance · <b>{(macro.croissance * 100).toFixed(1)} %/an</b></li>
              <li>Période · <b>{macro.periodeAnnees} an{macro.periodeAnnees > 1 ? "s" : ""}</b></li>
              <li>Unité · <b>{macro.unite}</b></li>
              {saved && <li className="text-verifie">✓ Enregistré</li>}
              {!canEdit && (
                <li className="pt-2 text-xs text-encre-muted">
                  Réglages du propriétaire — vous pouvez proposer une simulation alternative.
                </li>
              )}
            </ul>
          ) : (
            <div className="mt-3 space-y-3 text-sm">
              <Field label={`Dépenses de référence (${u}/an)`}>
                <input type="number" className="field" value={macro.depensesReference}
                  onChange={(e) => set("depensesReference", Number(e.target.value))} />
              </Field>
              <Field label={`Recettes de référence (${u}/an)`}>
                <input type="number" className="field" value={macro.recettesReference}
                  onChange={(e) => set("recettesReference", Number(e.target.value))} />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Inflation %/an">
                  <input type="number" step="0.1" className="field"
                    value={+(macro.inflation * 100).toFixed(2)}
                    onChange={(e) => set("inflation", Number(e.target.value) / 100)} />
                </Field>
                <Field label="Croissance %/an">
                  <input type="number" step="0.1" className="field"
                    value={+(macro.croissance * 100).toFixed(2)}
                    onChange={(e) => set("croissance", Number(e.target.value) / 100)} />
                </Field>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Période">
                  <select className="field" value={macro.periodeAnnees}
                    onChange={(e) => set("periodeAnnees", Number(e.target.value))}>
                    {PERIODES.map((p) => (
                      <option key={p} value={p}>{p} an{p > 1 ? "s" : ""}</option>
                    ))}
                  </select>
                </Field>
                <Field label="Unité">
                  <select className="field" value={macro.unite}
                    onChange={(e) => set("unite", e.target.value as BudgetUnite)}>
                    {UNITES.map((x) => <option key={x} value={x}>{x}</option>)}
                  </select>
                </Field>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button className="btn px-3 py-1.5 text-xs" onClick={() => { setMacro(initial); setEditing(false); }}>
                  Annuler
                </button>
                <button className="btn btn-primary px-3 py-1.5 text-xs" onClick={save} disabled={pending}>
                  {pending ? "Enregistrement…" : "Enregistrer"}
                </button>
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
}

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div>
      <div className="label mb-1">{label}</div>
      {children}
    </div>
  );
}
