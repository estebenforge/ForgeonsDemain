import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { AttestationPills, VerifBadge } from "@/components/ui";
import { EmpreinteRadarClient } from "@/components/EmpreinteRadarClient";
import { MesureCompareClient } from "@/components/MesureCompareClient";
import type { MeasureForCompare, CitizenForCompare } from "@/components/MesureCompareClient";
import { getStore } from "@/lib/db";
import { computeEcologie } from "@/lib/chiffrage";
import { flattenMeasures } from "@/lib/derived";
import type { EcoRating } from "@/types";

const ECO_POINTS: Record<EcoRating, number> = {
  "+++": 3, "++": 2, "+": 1, "n/a": 0, "-": -1, "--": -2, "---": -3,
};

function signe(n: number) {
  return (n > 0 ? "+ " : n < 0 ? "− " : "") + Math.abs(n).toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

export const dynamic = "force-dynamic";

const CAP_STYLE: Record<string, string> = {
  co2: "text-capital-co2",
  sols: "text-capital-sols",
  biodiversite: "text-capital-biodiv",
  eau: "text-capital-eau",
};

// Écran 04 — Page Empreinte écologique / pendant exact du Budget.
export default async function EmpreintePage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();
  const program = await store.getProgramBySlug(slug);
  if (!program) notFound();

  const costing = await store.getOfficialCosting(program.id, "ecologie");
  if (!costing?.ecologie) {
    return (
      <>
        <SiteHeader />
        <main className="mx-auto max-w-6xl px-6 py-8">
          <div className="label">
            <Link href={`/programme/${slug}`} className="hover:underline">
              {program.title}
            </Link>{" "}
            / empreinte
          </div>
          <h1 className="mt-1 text-2xl font-semibold">Empreinte écologique</h1>
          <div className="mt-6 card p-6 text-sm text-encre-soft">
            <p className="font-medium">Pas encore d&apos;empreinte d&apos;ensemble.</p>
            <p className="mt-2 text-encre-muted">
              L&apos;empreinte se chiffre globalement, en 4 capitaux non substituables
              (CO₂, sols, biodiversité, eau), jamais compensés entre eux. Le propriétaire
              n&apos;a pas encore publié d&apos;empreinte officielle pour ce programme.
            </p>
            <div className="mt-4 flex gap-2">
              <Link href={`/programme/${slug}`} className="btn">
                ← Retour au programme
              </Link>
              <Link href={`/programme/${slug}/budget`} className="btn">
                Voir le budget
              </Link>
            </div>
          </div>
        </main>
      </>
    );
  }

  const result = computeEcologie(costing.ecologie.postes, costing.methodologyVersion);
  const [simulations, evaluations, citizenBudgets] = await Promise.all([
    store.listSimulations(program.id, "ecologie"),
    store.listEvaluations(program.id, "ecologie"),
    store.listCitizenBudgets(program.id),
  ]);

  const measureContexts = flattenMeasures(program);

  const citizenEcoSummaries = citizenBudgets.map((cb) => {
    let ecoScore = 0;
    let co2Sum = 0;
    let solsSum = 0;
    let eauSum = 0;
    let ratedCount = 0;
    for (const mc of measureContexts) {
      const ov = cb.overrides[mc.measure.id];
      if (ov?.ecoRating) { ecoScore += ECO_POINTS[ov.ecoRating]; ratedCount++; }
      co2Sum += ov?.co2Value ?? mc.measure.costing.co2.value ?? 0;
      solsSum += ov?.solsValue ?? mc.measure.costing.sols.value ?? 0;
      eauSum += ov?.eauValue ?? mc.measure.costing.eau.value ?? 0;
    }
    return { id: cb.id, title: cb.title, ecoScore, ratedCount, co2Sum, solsSum, eauSum };
  });

  // Données pour le radar interactif
  const officialDataset = {
    id: "officiel",
    label: "Officiel",
    co2: result.capitaux.co2.value,
    sols: result.capitaux.sols.value,
    biodiversite: result.capitaux.biodiversite.value,
    eau: result.capitaux.eau.value,
  };
  const citizenRadarDatasets = citizenEcoSummaries.map((s) => ({
    id: s.id,
    label: s.title,
    co2: s.co2Sum,
    sols: s.solsSum,
    eau: s.eauSum,
    // biodiversite: absent des simulations citoyennes
  }));

  // Données pour la comparaison mesure par mesure
  const measuresForCompare: MeasureForCompare[] = measureContexts.map((mc) => ({
    id: mc.measure.id,
    title: mc.measure.title,
    group: `${mc.bloc.title} › ${mc.chapter.title}`,
    budget: mc.measure.costing.budget.value,
    co2: mc.measure.costing.co2.value,
    sols: mc.measure.costing.sols.value,
    eau: mc.measure.costing.eau.value,
  }));
  const citizensForCompare: CitizenForCompare[] = citizenBudgets.map((cb) => ({
    id: cb.id,
    title: cb.title,
    overrides: Object.fromEntries(
      Object.entries(cb.overrides).map(([k, v]) => [
        k,
        { budgetValue: v.budgetValue, co2Value: v.co2Value, solsValue: v.solsValue, eauValue: v.eauValue },
      ]),
    ),
  }));

  const caps = [
    { ...result.capitaux.co2, titre: "CO₂ (t eq)" },
    { ...result.capitaux.sols, titre: "Sols artif. (m²)" },
    { ...result.capitaux.biodiversite, titre: "Biodiversité" },
    { ...result.capitaux.eau, titre: "Eau" },
  ];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">
              <Link href={`/programme/${slug}`} className="hover:underline">
                {program.title}
              </Link>{" "}
              / empreinte
            </div>
            <h1 className="mt-1 flex items-center gap-3 text-2xl font-semibold">
              Empreinte écologique
              <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs font-normal text-encre-muted">
                Aucun score unique
              </span>
            </h1>
          </div>
          <Link href={`/programme/${slug}/budget`} className="btn">
            ↔ Comparer au Budget
          </Link>
        </div>

        {/* Toile d'araignée + évaluations */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="card p-5">
            <div className="label">Toile d&apos;araignée — 4 capitaux</div>
            <p className="mt-1 text-xs text-encre-muted">
              4 axes = 4 capitaux, chacun normalisé <b>séparément</b>. Sélectionne
              des simulations à superposer ci-dessous.
            </p>
            <EmpreinteRadarClient
              officialDataset={officialDataset}
              citizenDatasets={citizenRadarDatasets}
            />
          </div>

          <div className="card p-5">
            <div className="label">Évaluations sur ce programme</div>
            <p className="mt-1 text-xs text-encre-muted">
              Le chiffrage officiel du candidat + les évaluations indépendantes
              publiées par d&apos;autres acteurs.
            </p>
            <div className="mt-3 divide-y divide-trait">
              {evaluations.map((e) => (
                <div key={e.id} className="flex items-center justify-between gap-2 py-3">
                  <div className="flex items-center gap-2">
                    <span
                      className={
                        e.isReference || e.resume === "Mon chiffrage"
                          ? "text-encre"
                          : "text-encre-ghost"
                      }
                    >
                      {e.isReference || e.resume === "Mon chiffrage" ? "◉" : "○"}
                    </span>
                    <span className="text-sm font-medium">{e.authorLabel}</span>
                    {e.authorBadge && (
                      <VerifBadge badge={e.authorBadge} verified />
                    )}
                  </div>
                  {e.isReference ? (
                    <span className="rounded-full border border-encre bg-encre px-2 py-0.5 text-[10px] text-creme-50">
                      ◎ Référence officielle
                    </span>
                  ) : (
                    <span className="text-xs text-encre-muted">{e.resume}</span>
                  )}
                </div>
              ))}
            </div>
            <button className="btn mt-3 w-full">+ Publier ma propre évaluation</button>
          </div>
        </div>

        {/* Une trajectoire par capital — sans compensation */}
        <div className="mt-6">
          <div className="label mb-3">
            Une trajectoire par capital — sans compensation entre eux
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {caps.map((cap) => (
              <div key={cap.cle} className="card p-5">
                <div className="label">{cap.titre}</div>
                <div className={`mt-2 text-2xl font-semibold tabular-nums ${CAP_STYLE[cap.cle]}`}>
                  {cap.display}
                </div>
                <div className="mt-3 flex h-16 items-end gap-1">
                  {cap.trajectoire.map((t, i) => (
                    <div
                      key={i}
                      className="flex-1 rounded-t bg-creme-300"
                      style={{ height: `${Math.max(t.value * 100, 6)}%` }}
                    />
                  ))}
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-xs text-conteste">
            ⚠ jamais additionnés — un gain CO₂ ne compense pas une perte de sols ou
            d&apos;eau.
          </p>
        </div>

        {/* Postes d'impact */}
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-[1fr_320px]">
          <div className="card overflow-hidden p-5">
            <div className="flex items-center gap-2">
              <div className="label">Postes d&apos;impact</div>
              <span className="rounded-full border border-encre bg-encre px-2 py-0.5 text-[11px] text-creme-50">
                Chiffrage officiel
              </span>
            </div>
            <div className="mt-3 overflow-x-auto">
              <table className="w-full text-sm">
                <thead>
                  <tr className="label border-b border-trait text-left">
                    <th className="py-2 font-mono font-normal">Poste</th>
                    <th className="py-2 font-mono font-normal">CO₂</th>
                    <th className="py-2 font-mono font-normal">Sols</th>
                    <th className="py-2 font-mono font-normal">Biodiv.</th>
                    <th className="py-2 font-mono font-normal">Eau</th>
                    <th className="py-2 font-mono font-normal"></th>
                  </tr>
                </thead>
                <tbody>
                  {costing.ecologie.postes.map((p) => (
                    <tr key={p.id} className="border-b border-trait/60">
                      <td className="py-3 font-medium">{p.label}</td>
                      <td className="py-3 tabular-nums text-capital-co2">{p.co2.display}</td>
                      <td className="py-3 tabular-nums text-capital-sols">{p.sols.display}</td>
                      <td className="py-3 tabular-nums text-capital-biodiv">{p.biodiversite.display}</td>
                      <td className="py-3 tabular-nums text-capital-eau">{p.eau.display}</td>
                      <td className="py-3">
                        <AttestationPills a={p.attestations} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-xs text-encre-muted">
              Un même poste peut être positif sur un capital et négatif sur un autre —
              affiché tel quel.
            </p>
          </div>

          <aside className="space-y-4">
            <div className="card p-5">
              <div className="label">Hypothèses</div>
              <ul className="mt-2 space-y-1 text-sm text-encre-soft">
                {costing.ecologie.hypotheses.map((hyp) => (
                  <li key={hyp}>{hyp}</li>
                ))}
              </ul>
            </div>
            <div className="card p-5">
              <div className="label">Simulations alternatives</div>
              <p className="mt-1 text-xs text-encre-muted">
                Officiel + alternatives votables — comme le Budget.
              </p>
              <div className="mt-3 space-y-2">
                {simulations.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between rounded-lg border border-trait px-3 py-2 text-sm"
                  >
                    <div>
                      <div className="font-medium">{s.label}</div>
                      <div className="text-xs text-encre-muted">{s.resume}</div>
                    </div>
                    <span className="text-xs text-encre-muted">▲ {s.votes} ▼</span>
                  </div>
                ))}
              </div>
              <button className="btn mt-3 w-full">+ Proposer une simulation</button>
            </div>
          </aside>
        </div>

        {/* Comparaison mesure par mesure */}
        {citizensForCompare.length > 0 && (
          <MesureCompareClient
            measures={measuresForCompare}
            citizens={citizensForCompare}
            defaultCapital="co2"
          />
        )}

        {/* Simulations citoyennes */}
        {citizenEcoSummaries.length > 0 && (
          <div className="mt-8">
            <div className="label mb-3 flex items-center gap-2">
              Simulations citoyennes
              <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[10px] normal-case tracking-normal text-encre-muted">
                {citizenEcoSummaries.length} simulation{citizenEcoSummaries.length > 1 ? "s" : ""}
              </span>
            </div>
            <p className="mb-3 text-xs text-encre-muted">
              Chiffrages alternatifs proposés par la communauté. Score indicatif (+++ / ---) et capitaux numériques.
            </p>
            <div className="overflow-x-auto rounded-card border border-trait">
              <table className="w-full text-sm">
                <thead>
                  <tr className="label border-b border-trait bg-creme-100 text-left">
                    <th className="px-4 py-2 font-normal">Simulation</th>
                    <th className="px-4 py-2 font-normal">Score éco</th>
                    <th className="px-4 py-2 font-normal text-capital-co2">CO₂ (t eq/an)</th>
                    <th className="px-4 py-2 font-normal text-capital-sols">Sols (m²/an)</th>
                    <th className="px-4 py-2 font-normal text-capital-eau">Eau (m³/an)</th>
                    <th className="px-4 py-2 font-normal">Lien</th>
                  </tr>
                </thead>
                <tbody>
                  {citizenEcoSummaries.map((s) => (
                    <tr key={s.id} className="border-b border-trait/60 last:border-0">
                      <td className="px-4 py-3">
                        <div className="font-medium">{s.title}</div>
                        <div className="text-xs text-encre-ghost">{s.ratedCount} mesure{s.ratedCount !== 1 ? "s" : ""} notée{s.ratedCount !== 1 ? "s" : ""}</div>
                      </td>
                      <td className={`px-4 py-3 font-mono font-medium tabular-nums ${s.ecoScore > 0 ? "text-capital-biodiv" : s.ecoScore < 0 ? "text-conteste" : "text-encre-muted"}`}>
                        {s.ecoScore > 0 ? "+" : ""}{s.ecoScore} pts
                      </td>
                      <td className="px-4 py-3 font-mono tabular-nums text-capital-co2">{signe(s.co2Sum)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-capital-sols">{signe(s.solsSum)}</td>
                      <td className="px-4 py-3 font-mono tabular-nums text-capital-eau">{signe(s.eauSum)}</td>
                      <td className="px-4 py-3">
                        <Link
                          href={`/programme/${slug}/simuler/${s.id}`}
                          className="rounded border border-trait px-2 py-1 text-xs hover:border-encre-muted"
                        >
                          Voir →
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-2 text-xs text-conteste">
              ⚠ jamais additionnés entre capitaux — un gain CO₂ ne compense pas une perte de sols ou d&apos;eau.
            </p>
          </div>
        )}
      </main>
    </>
  );
}
