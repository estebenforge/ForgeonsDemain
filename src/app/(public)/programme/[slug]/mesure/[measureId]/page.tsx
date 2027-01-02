import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import ecologieMethodoV2 from "../../../../../../../methodologie/v2/ecologie.json";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { StarButton } from "@/components/StarButton";
import { ForkButton } from "@/components/ForkButton";
import { KeyMeasureTag, VerifBadge } from "@/components/ui";
import { SourcesList } from "@/components/SourcesEditor";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { resolvePublishedProgram } from "@/lib/published";
import { flattenMeasures } from "@/lib/derived";
import { safeHttpUrl } from "@/lib/validation";
import {
  BUDGET_VERT_AXES,
  formatCo2Tonnes,
  formatEauMm3,
  formatEur,
  formatSolsHa,
  measureToCostingInputV2,
  type BudgetVertAxisId,
  type BudgetVertState,
} from "@/lib/chiffrage/v2";

export const dynamic = "force-dynamic";

const AXES_META = new Map(
  ecologieMethodoV2.axes.map((a) => [a.id as BudgetVertAxisId, a]),
);

const STATE_BADGE: Record<BudgetVertState, { label: string; cls: string }> = {
  favorable: {
    label: "Favorable",
    cls: "border-capital-biodiv/40 bg-capital-biodiv/15 text-capital-biodiv",
  },
  mixte: { label: "Mixte", cls: "border-or-border bg-or-bg text-or" },
  neutre: { label: "Neutre", cls: "border-trait bg-creme-100 text-encre-ghost" },
  defavorable: {
    label: "Défavorable",
    cls: "border-conteste-border bg-conteste-bg text-conteste",
  },
  non_evalue: {
    label: "Non évalué",
    cls: "border-trait bg-creme-200 text-encre-muted",
  },
};

const RELATION_LABEL: Record<string, string> = {
  financee_par: "Financée par",
  depend_de: "Dépend de",
  en_tension_avec: "En tension avec",
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string; measureId: string }>;
}): Promise<Metadata> {
  const { slug, measureId } = await params;
  const rawProgram = await getStore().getProgramBySlug(slug);
  if (!rawProgram || rawProgram.visibility !== "public") {
    return { title: "Mesure — Forgeons Demain" };
  }
  const program = await resolvePublishedProgram(rawProgram);
  const mc = flattenMeasures(program).find((x) => x.measure.id === measureId);
  if (!mc) return { title: `${program.title} — Forgeons Demain` };
  const description = mc.measure.body.slice(0, 180) || program.resume;
  return {
    title: `${mc.measure.title} · ${program.title}`,
    description,
    openGraph: {
      title: `${mc.measure.title} — ${program.title}`,
      description,
      type: "article",
    },
  };
}

export default async function MeasurePermalinkPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string; measureId: string }>;
  searchParams: Promise<{ preview?: string }>;
}) {
  const { slug, measureId } = await params;
  const { preview } = await searchParams;
  const store = getStore();
  const {
    program: rawProgram,
    role,
    userId,
    isPreviewMode,
  } = await requireProgramReadBySlug(slug, preview);
  const program = await resolvePublishedProgram(rawProgram, {
    allowDraft: isPreviewMode,
  });

  const allMeasures = flattenMeasures(program);
  const mc = allMeasures.find((x) => x.measure.id === measureId);
  if (!mc) notFound();

  const { measure, bloc, chapter, intention, isKey } = mc;
  const titleById = new Map(allMeasures.map((x) => [x.measure.id, x.measure.title]));

  const [starredIds, attestations] = await Promise.all([
    userId ? store.listUserStarredIds(userId, "measure", [measure.id]) : Promise.resolve([]),
    store.listAttestations(program.id, { targetType: "measure", targetId: measure.id }),
  ]);

  const inputV2 = measureToCostingInputV2(measure, bloc.id, bloc.title);
  const phys = inputV2.ecologie.physical;

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="programme"
        role={role}
        previewToken={preview}
        subCrumb={{
          label: measure.title.length > 52 ? `${measure.title.slice(0, 52)}…` : measure.title,
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="max-w-4xl">
          {/* Fil d'Ariane interne à l'arbre */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-encre-muted">
            <div className="flex flex-wrap items-center gap-1.5">
              <Link href={`/programme/${slug}`} className="hover:text-encre hover:underline">
                ← Retour au programme
              </Link>
              <span className="text-trait">·</span>
              <span>{bloc.title}</span>
              <span>/</span>
              <span>{chapter.title}</span>
            </div>
          </div>

          {/* Titre & actions */}
          <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                {isKey && <KeyMeasureTag />}
                <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs text-encre-muted">
                  Intention : {intention.title}
                </span>
              </div>
              <h1 className="text-2xl font-semibold leading-snug">{measure.title}</h1>
              <p className="text-xs italic text-encre-muted">Le sens : {intention.sens}</p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <StarButton
                slug={slug}
                targetType="measure"
                targetId={measure.id}
                initialCount={measure.stars}
                initialStarred={starredIds.includes(measure.id)}
                label="Étoiler"
              />
              <ForkButton sourceSlug={slug} nodeId={measure.id} kind="measure" />
              <Link
                href={`/programme/${slug}/debats?targetType=measure&targetId=${measure.id}`}
                className="btn px-3 py-1.5 text-xs"
              >
                Débattre
              </Link>
              <Link
                href={`/programme/${slug}/proposer?kind=modifier-mesure&measureId=${measure.id}`}
                className="btn px-3 py-1.5 text-xs"
              >
                Proposer une modif
              </Link>
            </div>
          </div>

        {/* Description */}
        <div className="mt-6 card p-6">
          <div className="label mb-2">Exposé de la mesure</div>
          <p className="whitespace-pre-wrap text-sm leading-relaxed text-encre-soft">
            {measure.body || "Aucune description détaillée renseignée."}
          </p>
          {measure.smart && (
            <div className="mt-5 rounded-lg border border-trait bg-creme-100 p-4 text-sm">
              <div className="label mb-2">Objectif mesurable (SMART)</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 text-encre-soft">
                <div>
                  <span className="text-encre-muted">Indicateur :</span> {measure.smart.indicateur}
                </div>
                <div>
                  <span className="text-encre-muted">Cible :</span> {measure.smart.valeurCible}
                </div>
                <div>
                  <span className="text-encre-muted">Échéance :</span> {measure.smart.echeance}
                </div>
                {measure.smart.pointDepart && (
                  <div>
                    <span className="text-encre-muted">Départ :</span> {measure.smart.pointDepart}
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Double chiffrage */}
        <div className="mt-6 grid grid-cols-1 gap-6 md:grid-cols-2">
          <div className="card p-5">
            <div className="label mb-3">Budget (€)</div>
            {inputV2.budget.status === "non_chiffre" && (
              <p className="text-sm font-medium text-conteste">
                Non encore chiffré (exclu des totaux, jamais compté à 0 €).
              </p>
            )}
            {inputV2.budget.status === "sans_impact_budgetaire" && (
              <p className="text-sm font-medium text-encre-soft">
                Mesure réglementaire — sans impact budgétaire direct (0 €).
              </p>
            )}
            {inputV2.budget.status === "chiffre" && (
              <div className="space-y-2 text-sm">
                <div className="font-mono text-xl font-semibold">
                  {inputV2.budget.kind === "depense"
                    ? "− "
                    : inputV2.budget.kind === "recette"
                      ? "+ "
                      : "⇄ "}
                  {formatEur(inputV2.budget.amountEur, inputV2.budget.displayUnit)}
                  {inputV2.budget.horizon === "annuel"
                    ? " / an"
                    : inputV2.budget.horizon === "mandat"
                      ? " sur le mandat (5 ans)"
                      : ` ponctuel (année ${inputV2.budget.yearOffset ?? 1})`}
                </div>
                {(inputV2.budget.minEur !== undefined || inputV2.budget.maxEur !== undefined) && (
                  <div className="font-mono text-xs text-encre-muted">
                    Fourchette :{" "}
                    {formatEur(
                      inputV2.budget.minEur ?? inputV2.budget.amountEur,
                      inputV2.budget.displayUnit,
                    )}{" "}
                    à{" "}
                    {formatEur(
                      inputV2.budget.maxEur ?? inputV2.budget.amountEur,
                      inputV2.budget.displayUnit,
                    )}
                  </div>
                )}
              </div>
            )}
            {inputV2.budget.note && (
              <p className="mt-2 text-xs text-encre-muted">{inputV2.budget.note}</p>
            )}
          </div>

          <div className="card p-5">
            <div className="label mb-3">Budget Vert (6 axes)</div>
            <div className="space-y-2">
              {BUDGET_VERT_AXES.map((axisId) => {
                const q = inputV2.ecologie.axes[axisId];
                const state: BudgetVertState = q?.state ?? "neutre";
                const meta = AXES_META.get(axisId);
                const srcUrl = safeHttpUrl(q?.sourceUrl);
                return (
                  <div
                    key={axisId}
                    className="border-b border-trait/50 pb-1.5 text-xs last:border-0 last:pb-0"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-medium text-encre-soft">
                        {meta?.shortLabel ?? axisId}
                      </span>
                      <span
                        className={`rounded-full border px-2 py-0.5 text-[10px] ${STATE_BADGE[state].cls}`}
                      >
                        {STATE_BADGE[state].label}
                      </span>
                    </div>
                    {q?.justification && (
                      <p className="mt-0.5 text-encre-muted">{q.justification}</p>
                    )}
                    {srcUrl && (
                      <a
                        href={srcUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-[11px] text-encre-muted underline hover:text-encre"
                      >
                        Source ↗
                      </a>
                    )}
                  </div>
                );
              })}
            </div>
            {(phys?.co2TonnesPerYear !== undefined ||
              phys?.solsHectares !== undefined ||
              phys?.eauMillionM3PerYear !== undefined) && (
              <div className="mt-3 space-y-1 border-t border-trait pt-3 font-mono text-xs">
                {phys.co2TonnesPerYear !== undefined && (
                  <div className="text-capital-co2">
                    CO₂ : {formatCo2Tonnes(phys.co2TonnesPerYear)}
                  </div>
                )}
                {phys.solsHectares !== undefined && (
                  <div className="text-capital-sols">
                    Sols (mandat) : {formatSolsHa(phys.solsHectares)}
                  </div>
                )}
                {phys.eauMillionM3PerYear !== undefined && (
                  <div className="text-capital-eau">
                    Eau : {formatEauMm3(phys.eauMillionM3PerYear)}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Liens entre mesures */}
        {measure.relations && measure.relations.length > 0 && (
          <div className="mt-6 card p-5">
            <div className="label mb-3">Liens avec d&apos;autres mesures</div>
            <ul className="space-y-2 text-sm">
              {measure.relations.map((rel) => (
                <li key={rel.id} className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs text-encre-muted">
                    {RELATION_LABEL[rel.type] ?? rel.type}
                  </span>
                  <Link
                    href={`/programme/${slug}/mesure/${rel.targetMeasureId}`}
                    className="font-medium underline hover:opacity-80"
                  >
                    {titleById.get(rel.targetMeasureId) ?? rel.targetMeasureId}
                  </Link>
                  {rel.note && <span className="text-xs text-encre-muted">— {rel.note}</span>}
                </li>
              ))}
            </ul>
          </div>
        )}

        {/* Sources */}
        {measure.sources && measure.sources.length > 0 && (
          <div className="mt-6 card p-5">
            <div className="label mb-2">Sources</div>
            <SourcesList sources={measure.sources} />
          </div>
        )}

        {/* Attestations d'auditeurs v1 */}
        <div className="mt-6 card p-5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="label">Attestations d&apos;auditeurs ({attestations.length})</div>
            <Link
              href={`/programme/${slug}/attestations?targetType=measure&targetId=${measure.id}`}
              className="btn px-3 py-1 text-xs"
            >
              + Auditer cette mesure
            </Link>
          </div>
          {attestations.length === 0 ? (
            <p className="mt-2 text-xs text-encre-muted">
              Aucune attestation d&apos;auditeur publiée sur cette mesure pour l&apos;instant.
            </p>
          ) : (
            <div className="mt-3 space-y-3">
              {attestations.map((a) => (
                <div
                  key={a.id}
                  className="rounded-lg border border-trait bg-creme-100/50 p-3 text-sm"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-medium">{a.auditorName ?? a.auditorId}</span>
                      {a.auditorBadge && (
                        <VerifBadge badge={a.auditorBadge} verified={Boolean(a.auditorVerified)} />
                      )}
                      <span className="rounded-full border border-trait bg-surface px-2 py-0.5 text-[10px] uppercase">
                        {a.aspect}
                      </span>
                    </div>
                    <span
                      className={`rounded-full border px-2 py-0.5 text-xs font-medium ${
                        a.stance === "atteste"
                          ? "border-verifie/40 bg-verifie/10 text-verifie"
                          : a.stance === "conteste"
                            ? "border-conteste-border bg-conteste-bg text-conteste"
                            : "border-or-border bg-or-bg text-or"
                      }`}
                    >
                      {a.stance === "atteste"
                        ? "✓ Attesté"
                        : a.stance === "conteste"
                          ? "✕ Contesté"
                          : "△ Avec réserve"}
                    </span>
                  </div>
                  <p className="mt-2 text-xs text-encre-soft">{a.rationale}</p>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="mt-6">
          <Link href={`/programme/${slug}`} className="btn">
            ← Retour au programme
          </Link>
        </div>
        </div>
      </main>
    </>
  );
}
