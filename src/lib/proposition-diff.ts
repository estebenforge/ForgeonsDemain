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
      if (!parent || parent.kind !== "intention") {
        throw new Error("Intention cible introuvable dans ce programme.");
      }
      const parentTitle = parent.node.title;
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
        const fields: Array<[keyof typeof m.costing, string]> = [
          ["budget", "Budget"],
          ["co2", "CO₂"],
          ["sols", "Sols"],
          ["biodiversite", "Biodiversité"],
          ["eau", "Eau"],
        ];
        for (const [key, label] of fields) {
          const nextDisplay = payload.patch.costing[key]?.display;
          const prevDisplay = m.costing[key]?.display;
          if (nextDisplay !== undefined && nextDisplay !== prevDisplay) {
            avantLines.push(`${label} : ${prevDisplay}`);
            apresLines.push(`${label} : ${nextDisplay}`);
          }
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
      if (!parent || parent.kind !== "chapter") {
        throw new Error("Chapitre cible introuvable dans ce programme.");
      }
      const chapterTitle = parent.node.title;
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
