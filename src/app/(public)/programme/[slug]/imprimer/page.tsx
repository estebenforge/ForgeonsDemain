import Link from "next/link";
import { PrintButton } from "@/components/PrintButton";
import { ForgeonsLogo } from "@/components/icons";
import { getStore } from "@/lib/db";
import { canEdit, requireProgramReadBySlug } from "@/lib/auth/guards";
import { normalizeVersion } from "@/lib/diff";
import {
  BUDGET_VERT_AXES,
  computeBudgetV2,
  computeEmpreinteV2,
  formatCo2Tonnes,
  formatEauMm3,
  formatEur,
  formatSignedEur,
  formatSolsHa,
  macroLegacyToV2,
  programToCostingInputsV2,
  type BudgetVertState,
  type MeasureBudgetV2,
} from "@/lib/chiffrage/v2";
import type { Program } from "@/types";

export const dynamic = "force-dynamic";

const STATE_LABEL: Record<BudgetVertState, string> = {
  favorable: "Favorable",
  mixte: "Mixte",
  neutre: "Neutre",
  defavorable: "Défavorable",
  non_evalue: "Non évalué",
};

function fmtBudget(b: MeasureBudgetV2): string {
  if (b.status === "non_chiffre") return "Non chiffré";
  if (b.status === "sans_impact_budgetaire") return "Réglementaire (0 €)";
  const sign = b.kind === "depense" ? "− " : b.kind === "recette" ? "+ " : "⇄ ";
  const hor =
    b.horizon === "annuel"
      ? "/an"
      : b.horizon === "mandat"
        ? " (mandat 5 ans)"
        : ` (ponctuel A${b.yearOffset ?? 1})`;
  return `${sign}${formatEur(b.amountEur, b.displayUnit)}${hor}`;
}

export default async function PrintProgramPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string; draft?: string }>;
}) {
  const { slug } = await params;
  const { preview, draft } = await searchParams;
  const store = getStore();
  const { program, role, isPreviewMode } = await requireProgramReadBySlug(slug, preview);

  const allowDraft = draft === "1" && (canEdit(role) || isPreviewMode);
  const publishedSnapshot =
    !allowDraft && program.publishedVersionId
      ? await store.getVersion(program.publishedVersionId)
      : null;

  const displayProgram: Program = publishedSnapshot
    ? {
        ...program,
        version: publishedSnapshot.version,
        blocs: publishedSnapshot.blocs,
        avantPropos: publishedSnapshot.avantPropos,
        macroBudget: publishedSnapshot.macroBudget ?? program.macroBudget,
      }
    : program;

  const owner = await store.getUser(program.ownerId);
  const inputs = programToCostingInputsV2(displayProgram);
  const inputsById = new Map(inputs.map((m) => [m.measureId, m]));
  const budgetV2 = computeBudgetV2(inputs, macroLegacyToV2(displayProgram.macroBudget));
  const empreinteV2 = computeEmpreinteV2(inputs);
  const relevant = budgetV2.coverage.estimatedCount + budgetV2.coverage.unestimatedCount;

  const exportSuffix = preview
    ? `&preview=${encodeURIComponent(preview)}`
    : allowDraft
      ? "&draft=1"
      : "";

  return (
    <div className="min-h-screen bg-white text-encre">
      {/* Barre d'actions masquée à l'impression */}
      <div className="no-print sticky top-0 z-10 border-b border-trait bg-creme-100 px-6 py-3">
        <div className="mx-auto flex max-w-4xl flex-wrap items-center justify-between gap-3">
          <Link href={`/programme/${slug}`} className="btn px-3 py-1.5 text-xs">
            ← Retour au programme
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`/api/programme/${slug}/export?format=md${exportSuffix}`}
              className="btn px-3 py-1.5 text-xs"
            >
              ↓ Markdown
            </a>
            <a
              href={`/api/programme/${slug}/export?format=json${exportSuffix}`}
              className="btn px-3 py-1.5 text-xs"
            >
              ↓ JSON
            </a>
            <PrintButton />
          </div>
        </div>
      </div>

      {/* Document imprimable */}
      <article className="mx-auto max-w-4xl space-y-8 px-8 py-10">
        <header className="border-b-2 border-encre pb-6">
          <div className="flex items-center gap-2 font-mono text-xs uppercase tracking-wider text-encre-muted">
            <ForgeonsLogo className="h-5 w-5 shrink-0" />
            <span>
              Forgeons Demain · Version v{normalizeVersion(displayProgram.version)} ·{" "}
              {new Date().toLocaleDateString("fr-FR")}
            </span>
          </div>
          <h1 className="mt-2 text-3xl font-bold">{displayProgram.title}</h1>
          {owner && (
            <p className="mt-1 text-sm text-encre-muted">Porté par {owner.name}</p>
          )}
          {displayProgram.resume && (
            <p className="mt-3 text-base text-encre-soft">{displayProgram.resume}</p>
          )}
        </header>

        {displayProgram.avantPropos && (
          <section>
            <h2 className="text-lg font-semibold">Avant-propos</h2>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-encre-soft">
              {displayProgram.avantPropos}
            </p>
          </section>
        )}

        {/* Synthèse Double Chiffrage v2 */}
        <section className="print-avoid-break rounded-lg border border-trait p-5">
          <h2 className="text-lg font-semibold">Synthèse Double Chiffrage v2</h2>
          <div className="mt-3 grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
            <div>
              <div className="text-xs text-encre-muted">Dépenses (/an)</div>
              <div className="font-mono font-semibold">
                − {formatEur(budgetV2.depenses.annualizedAvgEur)}
              </div>
            </div>
            <div>
              <div className="text-xs text-encre-muted">Recettes (/an)</div>
              <div className="font-mono font-semibold">
                + {formatEur(budgetV2.recettes.annualizedAvgEur)}
              </div>
            </div>
            <div>
              <div className="text-xs text-encre-muted">Solde net (/an)</div>
              <div className="font-mono font-semibold">
                {formatSignedEur(budgetV2.measuresNetBalance.annualizedAvgEur)}
              </div>
            </div>
            <div>
              <div className="text-xs text-encre-muted">Couverture</div>
              <div className="font-mono font-semibold">
                {budgetV2.coverage.estimatedCount}/{relevant} ({budgetV2.coverage.nonBudgetaryCount}{" "}
                régl.)
              </div>
            </div>
          </div>

          <div className="mt-4 border-t border-trait pt-4">
            <div className="mb-2 text-xs font-semibold uppercase text-encre-muted">
              Budget Vert — 6 axes / 9 limites planétaires (sans compensation)
            </div>
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b border-trait text-left">
                  <th className="py-1">Axe</th>
                  <th className="py-1 text-right">Favorable</th>
                  <th className="py-1 text-right">Mixte</th>
                  <th className="py-1 text-right">Défavorable</th>
                  <th className="py-1 text-right">Non évalué</th>
                </tr>
              </thead>
              <tbody>
                {BUDGET_VERT_AXES.map((axId) => {
                  const ax = empreinteV2.axes[axId];
                  return (
                    <tr key={axId} className="border-b border-trait/40 last:border-0">
                      <td className="py-1 font-medium">{ax.label}</td>
                      <td className="py-1 text-right font-mono">{ax.buckets.favorable.measureCount}</td>
                      <td className="py-1 text-right font-mono">{ax.buckets.mixte.measureCount}</td>
                      <td className="py-1 text-right font-mono">
                        {ax.buckets.defavorable.measureCount}
                      </td>
                      <td className="py-1 text-right font-mono">
                        {ax.buckets.non_evalue.measureCount}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            <div className="mt-3 flex flex-wrap gap-4 font-mono text-xs text-encre-soft">
              <span>
                CO₂ :{" "}
                {empreinteV2.physical.co2.netTotal !== null
                  ? formatCo2Tonnes(empreinteV2.physical.co2.netTotal)
                  : "Non quantifié"}
              </span>
              <span>
                Sols :{" "}
                {empreinteV2.physical.sols.netTotal !== null
                  ? formatSolsHa(empreinteV2.physical.sols.netTotal)
                  : "Non quantifié"}
              </span>
              <span>
                Eau :{" "}
                {empreinteV2.physical.eau.netTotal !== null
                  ? formatEauMm3(empreinteV2.physical.eau.netTotal)
                  : "Non quantifié"}
              </span>
            </div>
          </div>
        </section>

        {/* Contenu complet */}
        <div className="space-y-8">
          {displayProgram.blocs.map((bloc, bIdx) => (
            <section key={bloc.id} className="space-y-4">
              <div className="border-b border-encre pb-2">
                <div className="font-mono text-xs uppercase text-encre-muted">
                  Bloc {bIdx + 1}
                </div>
                <h2 className="text-2xl font-bold">{bloc.title}</h2>
                {bloc.intro && <p className="mt-1 text-sm text-encre-soft">{bloc.intro}</p>}
              </div>

              {bloc.chapters.map((chapter) => (
                <div key={chapter.id} className="space-y-3 pl-2">
                  <h3 className="text-lg font-semibold">Chapitre — {chapter.title}</h3>
                  {chapter.intro && <p className="text-sm text-encre-soft">{chapter.intro}</p>}

                  {chapter.intentions.map((intention) => (
                    <div key={intention.id} className="space-y-2 pl-2">
                      <h4 className="text-base font-medium">Intention — {intention.title}</h4>
                      {intention.sens && (
                        <p className="text-xs italic text-encre-muted">
                          Le sens : {intention.sens}
                        </p>
                      )}

                      <div className="space-y-3">
                        {intention.measures.map((m) => {
                          const isKey = intention.keyMeasureId === m.id;
                          const inp = inputsById.get(m.id);
                          const touchedAxes = inp
                            ? BUDGET_VERT_AXES.filter(
                                (ax) => (inp.ecologie.axes[ax]?.state ?? "neutre") !== "neutre",
                              )
                            : [];
                          return (
                            <div
                              key={m.id}
                              className="print-avoid-break rounded border border-trait p-3"
                            >
                              <div className="flex items-baseline justify-between gap-2">
                                <div className="font-semibold text-sm">
                                  {isKey ? "★ " : ""}
                                  {m.title}
                                </div>
                                {inp && (
                                  <span className="shrink-0 font-mono text-xs text-encre-muted">
                                    {fmtBudget(inp.budget)}
                                  </span>
                                )}
                              </div>
                              {m.body && (
                                <p className="mt-1 whitespace-pre-wrap text-xs leading-relaxed text-encre-soft">
                                  {m.body}
                                </p>
                              )}
                              {m.smart && (
                                <div className="mt-1.5 text-[11px] text-encre-muted">
                                  <b>SMART :</b> {m.smart.indicateur} → {m.smart.valeurCible} (
                                  {m.smart.echeance})
                                </div>
                              )}
                              {touchedAxes.length > 0 && inp && (
                                <div className="mt-1 text-[11px] text-encre-muted">
                                  <b>Budget Vert :</b>{" "}
                                  {touchedAxes
                                    .map(
                                      (ax) =>
                                        `${empreinteV2.axes[ax].shortLabel} (${STATE_LABEL[inp.ecologie.axes[ax]!.state]})`,
                                    )
                                    .join(" · ")}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              ))}
            </section>
          ))}
        </div>
      </article>
    </div>
  );
}
