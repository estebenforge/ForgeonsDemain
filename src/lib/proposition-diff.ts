import type { Program, PropositionPayload } from "@/types";
import { findNode } from "@/lib/db/tree-ops";

export interface ComputedPropositionDiff {
  targetLabel: string;
  avant?: string;
  apres?: string;
}

/**
 * Calcule de manière autoritaire côté serveur le résumé `targetLabel` / `avant` / `apres`
 * d'une proposition à partir de l'arbre réel du programme + `payload`.
 * Empêche toute falsification visuelle entre ce qui est revu et ce qui sera appliqué.
 */
export function computePropositionDiff(
  program: Program,
  payload: PropositionPayload,
): ComputedPropositionDiff {
  switch (payload.kind) {
    case "nouvelle-mesure": {
      const parent = findNode(program.blocs, payload.intentionId);
      const parentTitle =
        parent && parent.kind === "intention" ? parent.node.title : "Intention";
      const star = payload.suggestKey ? " ★ (mesure clé suggérée)" : "";
      return {
        targetLabel: `Nouvelle mesure dans « ${parentTitle} » : ${payload.measure.title}`,
        avant: undefined,
        apres: `${payload.measure.title}${star}\n${payload.measure.body}`.trim(),
      };
    }

    case "modifier-mesure": {
      const found = findNode(program.blocs, payload.measureId);
      if (!found || found.kind !== "measure") {
        throw new Error("Mesure cible introuvable dans ce programme.");
      }
      const m = found.node;
      const avantLines: string[] = [];
      const apresLines: string[] = [];
      if (payload.patch.title !== undefined && payload.patch.title !== m.title) {
        avantLines.push(`Titre : ${m.title}`);
        apresLines.push(`Titre : ${payload.patch.title}`);
      }
      if (payload.patch.body !== undefined && payload.patch.body !== m.body) {
        avantLines.push(`Contenu : ${m.body || "(vide)"}`);
        apresLines.push(`Contenu : ${payload.patch.body || "(vide)"}`);
      }
      if (payload.patch.costing) {
        if (payload.patch.costing.budget?.display !== m.costing.budget.display) {
          avantLines.push(`Budget : ${m.costing.budget.display}`);
          apresLines.push(`Budget : ${payload.patch.costing.budget.display}`);
        }
        if (payload.patch.costing.co2?.display !== m.costing.co2.display) {
          avantLines.push(`CO₂ : ${m.costing.co2.display}`);
          apresLines.push(`CO₂ : ${payload.patch.costing.co2.display}`);
        }
      }
      if (avantLines.length === 0) {
        avantLines.push(`${m.title}\n${m.body}`.trim());
        apresLines.push(
          `${payload.patch.title ?? m.title}\n${payload.patch.body ?? m.body}`.trim(),
        );
      }
      return {
        targetLabel: `Modifier « ${m.title} »`,
        avant: avantLines.join("\n"),
        apres: apresLines.join("\n"),
      };
    }

    case "nouvelle-intention": {
      const parent = findNode(program.blocs, payload.chapterId);
      const chapterTitle =
        parent && parent.kind === "chapter" ? parent.node.title : "Chapitre";
      return {
        targetLabel: `Nouvelle intention dans « ${chapterTitle} » : ${payload.intention.title}`,
        avant: undefined,
        apres: `${payload.intention.title}\nSens : ${payload.intention.sens}`.trim(),
      };
    }

    case "modifier-sens": {
      const found = findNode(program.blocs, payload.intentionId);
      if (!found || found.kind !== "intention") {
        throw new Error("Intention cible introuvable dans ce programme.");
      }
      return {
        targetLabel: `Modifier le sens de « ${found.node.title} »`,
        avant: found.node.sens,
        apres: payload.sens,
      };
    }
  }
}
