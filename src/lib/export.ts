import type { Measure, Program } from "@/types";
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

const STATE_LABEL: Record<BudgetVertState, string> = {
  favorable: "Favorable",
  mixte: "Mixte",
  neutre: "Neutre",
  defavorable: "Défavorable",
  non_evalue: "Non évalué",
};

function formatMeasureBudgetMd(budget: MeasureBudgetV2): string {
  if (budget.status === "non_chiffre") return "Non chiffré";
  if (budget.status === "sans_impact_budgetaire") return "Sans impact budgétaire (0 €)";
  const sign =
    budget.kind === "depense" ? "− " : budget.kind === "recette" ? "+ " : "⇄ ";
  const horizon =
    budget.horizon === "annuel"
      ? "/an"
      : budget.horizon === "mandat"
        ? " (mandat 5 ans)"
        : ` (ponctuel A${budget.yearOffset ?? 1})`;
  const base = `${sign}${formatEur(budget.amountEur, budget.displayUnit)}${horizon}`;
  if (budget.minEur !== undefined || budget.maxEur !== undefined) {
    const lo = formatEur(budget.minEur ?? budget.amountEur, budget.displayUnit);
    const hi = formatEur(budget.maxEur ?? budget.amountEur, budget.displayUnit);
    return `${base} [fourchette : ${lo} – ${hi}]`;
  }
  return base;
}

/**
 * Exporte un programme complet en Markdown structuré (avec Double Chiffrage v2,
 * 6 axes Budget Vert non compensés et arborescence complète).
 */
export function exportProgramToMarkdown(
  program: Program,
  opts?: { versionLabel?: string; exportedAt?: Date },
): string {
  const version = normalizeVersion(opts?.versionLabel ?? program.version);
  const exportedAt = (opts?.exportedAt ?? new Date()).toISOString().slice(0, 10);
  const inputs = programToCostingInputsV2(program);
  const inputsById = new Map(inputs.map((m) => [m.measureId, m]));
  const budgetV2 = computeBudgetV2(inputs, macroLegacyToV2(program.macroBudget));
  const empreinteV2 = computeEmpreinteV2(inputs);

  const lines: string[] = [];
  lines.push(`# ${program.title}`);
  lines.push("");
  lines.push(
    `> Version \`v${version}\` · Visibilité : \`${program.visibility}\` · Exporté le ${exportedAt} · Méthodologie \`v2\``,
  );
  lines.push("");

  if (program.resume) {
    lines.push("## Résumé");
    lines.push("");
    lines.push(program.resume);
    lines.push("");
  }

  if (program.avantPropos) {
    lines.push("## Avant-propos");
    lines.push("");
    lines.push(program.avantPropos);
    lines.push("");
  }

  // Synthèse Double Chiffrage v2
  const relevant = budgetV2.coverage.estimatedCount + budgetV2.coverage.unestimatedCount;
  lines.push("## Synthèse Double Chiffrage v2");
  lines.push("");
  lines.push("### Volet 1 — Budget (€ normalisés)");
  lines.push("");
  lines.push(
    `- **Couverture** : ${budgetV2.coverage.estimatedCount} / ${relevant} mesures budgétaires chiffrées (${budgetV2.coverage.nonBudgetaryCount} réglementaires à 0 €, ${budgetV2.coverage.unestimatedCount} non encore chiffrées)`,
  );
  lines.push(
    `- **Dépenses nouvelles** : − ${formatEur(budgetV2.depenses.annualizedAvgEur)}/an (${formatEur(budgetV2.depenses.mandatEur)} sur 5 ans)`,
  );
  lines.push(
    `- **Recettes nouvelles** : + ${formatEur(budgetV2.recettes.annualizedAvgEur)}/an (${formatEur(budgetV2.recettes.mandatEur)} sur 5 ans)`,
  );
  lines.push(
    `- **Redéploiements** : ${formatEur(budgetV2.redeploiements.annualizedAvgEur)}/an (impact nul sur le solde)`,
  );
  lines.push(
    `- **Solde net des mesures** : ${formatSignedEur(budgetV2.measuresNetBalance.annualizedAvgEur)}/an`,
  );
  lines.push("");

  lines.push("### Volet 2 — Budget Vert (6 axes / 9 limites planétaires, sans compensation)");
  lines.push("");
  lines.push("| Axe | Favorable | Mixte | Défavorable | Non évalué | Neutre |");
  lines.push("| --- | ---: | ---: | ---: | ---: | ---: |");
  for (const axisId of BUDGET_VERT_AXES) {
    const ax = empreinteV2.axes[axisId];
    lines.push(
      `| ${ax.label} | ${ax.buckets.favorable.measureCount} | ${ax.buckets.mixte.measureCount} | ${ax.buckets.defavorable.measureCount} | ${ax.buckets.non_evalue.measureCount} | ${ax.buckets.neutre.measureCount} |`,
    );
  }
  lines.push("");

  const physLines: string[] = [];
  if (empreinteV2.physical.co2.netTotal !== null) {
    physLines.push(
      `- **CO₂eq** : ${formatCo2Tonnes(empreinteV2.physical.co2.netTotal)} (${empreinteV2.physical.co2.quantifiedCount}/${empreinteV2.physical.co2.totalRelevantCount} quantifiées)`,
    );
  }
  if (empreinteV2.physical.sols.netTotal !== null) {
    physLines.push(
      `- **Sols (mandat)** : ${formatSolsHa(empreinteV2.physical.sols.netTotal)} (${empreinteV2.physical.sols.quantifiedCount}/${empreinteV2.physical.sols.totalRelevantCount} quantifiées)`,
    );
  }
  if (empreinteV2.physical.eau.netTotal !== null) {
    physLines.push(
      `- **Eau douce** : ${formatEauMm3(empreinteV2.physical.eau.netTotal)} (${empreinteV2.physical.eau.quantifiedCount}/${empreinteV2.physical.eau.totalRelevantCount} quantifiées)`,
    );
  }
  if (physLines.length > 0) {
    lines.push("### Indicateurs physiques sourcés (Étage 2, séparés)");
    lines.push("");
    lines.push(...physLines);
    lines.push("");
  }

  // Arborescence complète
  lines.push("## Contenu du programme");
  lines.push("");
  for (const bloc of program.blocs) {
    lines.push(`### Bloc — ${bloc.title}`);
    if (bloc.intro) {
      lines.push("");
      lines.push(bloc.intro);
    }
    lines.push("");

    for (const chapter of bloc.chapters) {
      lines.push(`#### Chapitre — ${chapter.title}`);
      if (chapter.intro) {
        lines.push("");
        lines.push(chapter.intro);
      }
      lines.push("");

      for (const intention of chapter.intentions) {
        lines.push(`##### Intention — ${intention.title}`);
        if (intention.sens) {
          lines.push("");
          lines.push(`*Le sens : ${intention.sens}*`);
        }
        lines.push("");

        for (const measure of intention.measures) {
          const isKey = intention.keyMeasureId === measure.id;
          const input = inputsById.get(measure.id);
          lines.push(`###### ${isKey ? "★ " : ""}${measure.title}`);
          lines.push("");
          if (measure.body) {
            lines.push(measure.body);
            lines.push("");
          }
          if (measure.smart) {
            lines.push(
              `- **Objectif SMART** : ${measure.smart.indicateur} → **${measure.smart.valeurCible}** (échéance : ${measure.smart.echeance}${measure.smart.pointDepart ? `, départ : ${measure.smart.pointDepart}` : ""})`,
            );
          }
          if (input) {
            lines.push(`- **Budget** : ${formatMeasureBudgetMd(input.budget)}`);
            const touchedAxes = BUDGET_VERT_AXES.filter(
              (ax) => (input.ecologie.axes[ax]?.state ?? "neutre") !== "neutre",
            );
            if (touchedAxes.length > 0) {
              const summary = touchedAxes
                .map(
                  (ax) =>
                    `${empreinteV2.axes[ax].shortLabel} : ${STATE_LABEL[input.ecologie.axes[ax]!.state]}`,
                )
                .join(" ; ");
              lines.push(`- **Budget Vert** : ${summary}`);
            }
          }
          if (measure.sources && measure.sources.length > 0) {
            const srcText = measure.sources
              .map((s) => (s.url ? `[${s.label}](${s.url})` : s.label))
              .join(" · ");
            lines.push(`- **Sources** : ${srcText}`);
          }
          lines.push("");
        }
      }
    }
  }

  return lines.join("\n").trim() + "\n";
}

/**
 * Construit un export JSON normalisé et autonome d'un programme (sans fuite de données privées).
 */
export function exportProgramToJson(
  program: Program,
  opts?: { versionLabel?: string; exportedAt?: Date },
) {
  const version = normalizeVersion(opts?.versionLabel ?? program.version);
  const inputs = programToCostingInputsV2(program);
  const budgetV2 = computeBudgetV2(inputs, macroLegacyToV2(program.macroBudget));
  const empreinteV2 = computeEmpreinteV2(inputs);

  const sanitizeMeasure = (m: Measure) => ({
    id: m.id,
    title: m.title,
    body: m.body,
    status: m.status ?? "idee",
    stars: m.stars,
    smart: m.smart ?? null,
    budgetV2: m.budgetV2 ?? null,
    ecologieV2: m.ecologieV2 ?? null,
    relations: m.relations ?? [],
    sources: m.sources ?? [],
    copiedFrom: m.copiedFrom ?? null,
  });

  return {
    schema: "forgeons-demain/program-export/v2",
    exportedAt: (opts?.exportedAt ?? new Date()).toISOString(),
    program: {
      id: program.id,
      slug: program.slug,
      title: program.title,
      version,
      visibility: program.visibility,
      resume: program.resume,
      avantPropos: program.avantPropos,
      stars: program.stars,
      forks: program.forks,
      forkedFrom: program.forkedFrom ?? null,
      blocs: program.blocs.map((b) => ({
        id: b.id,
        title: b.title,
        intro: b.intro ?? null,
        chapters: b.chapters.map((c) => ({
          id: c.id,
          title: c.title,
          intro: c.intro ?? null,
          intentions: c.intentions.map((i) => ({
            id: i.id,
            title: i.title,
            sens: i.sens,
            keyMeasureId: i.keyMeasureId,
            measures: i.measures.map(sanitizeMeasure),
          })),
        })),
      })),
      premiersJours: program.premiersJours ?? null,
    },
    chiffrageV2: {
      budget: budgetV2,
      empreinte: empreinteV2,
    },
  };
}
