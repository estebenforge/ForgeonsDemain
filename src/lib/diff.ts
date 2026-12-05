import type { Bloc, IndicativeCosting } from "@/types";
import { flattenMeasuresFromBlocs } from "./derived";

// Diff entre deux snapshots de blocs (versions d'un programme).
// Comparaison par ID de mesure : added / removed / modified / unchanged.
// Les changements de structure (blocs/chapitres) sont signalés séparément.
// Aucune magic : on compare les champs un par un, textuellement.

export interface MeasureDiffEntry {
  id: string;
  status: "added" | "removed" | "modified" | "unchanged";
  title: string;
  changes: string[]; // descriptions textuelles des champs modifiés
  bloc: string;
  chapter: string;
  intention: string;
}

export interface StructuralEntry {
  kind: "bloc" | "chapitre";
  status: "added" | "removed";
  title: string;
}

export interface ProgramDiff {
  structural: StructuralEntry[];
  measures: MeasureDiffEntry[];
  stats: {
    added: number;
    removed: number;
    modified: number;
    unchanged: number;
  };
}

const CAP_LABELS: (keyof IndicativeCosting)[] = [
  "budget",
  "co2",
  "sols",
  "biodiversite",
  "eau",
];
const CAP_NAMES: Record<keyof IndicativeCosting, string> = {
  budget: "Budget €",
  co2: "CO₂",
  sols: "Sols",
  biodiversite: "Biodiv.",
  eau: "Eau",
};

export function diffBlocs(from: Bloc[], to: Bloc[]): ProgramDiff {
  // ── Diff structurel (blocs / chapitres) ────────────────────────────────────
  const structural: StructuralEntry[] = [];

  const fromBlocIds = new Set(from.map((b) => b.id));
  const toBlocIds = new Set(to.map((b) => b.id));

  for (const b of to) {
    if (!fromBlocIds.has(b.id)) structural.push({ kind: "bloc", status: "added", title: b.title });
  }
  for (const b of from) {
    if (!toBlocIds.has(b.id)) structural.push({ kind: "bloc", status: "removed", title: b.title });
  }

  // Chapitres
  const fromChapIds = new Set(from.flatMap((b) => b.chapters.map((c) => c.id)));
  const toChapIds = new Set(to.flatMap((b) => b.chapters.map((c) => c.id)));
  for (const b of to) {
    for (const c of b.chapters) {
      if (!fromChapIds.has(c.id))
        structural.push({ kind: "chapitre", status: "added", title: `${b.title} › ${c.title}` });
    }
  }
  for (const b of from) {
    for (const c of b.chapters) {
      if (!toChapIds.has(c.id))
        structural.push({ kind: "chapitre", status: "removed", title: `${b.title} › ${c.title}` });
    }
  }

  // ── Diff des mesures ────────────────────────────────────────────────────────
  const fromMeasures = flattenMeasuresFromBlocs(from);
  const toMeasures = flattenMeasuresFromBlocs(to);

  const fromMap = new Map(fromMeasures.map((mc) => [mc.measure.id, mc]));
  const toMap = new Map(toMeasures.map((mc) => [mc.measure.id, mc]));

  const entries: MeasureDiffEntry[] = [];

  // Ajoutées
  for (const [id, mc] of toMap) {
    if (!fromMap.has(id)) {
      entries.push({
        id,
        status: "added",
        title: mc.measure.title,
        changes: [],
        bloc: mc.bloc.title,
        chapter: mc.chapter.title,
        intention: mc.intention.title,
      });
    }
  }

  // Supprimées
  for (const [id, mc] of fromMap) {
    if (!toMap.has(id)) {
      entries.push({
        id,
        status: "removed",
        title: mc.measure.title,
        changes: [],
        bloc: mc.bloc.title,
        chapter: mc.chapter.title,
        intention: mc.intention.title,
      });
    }
  }

  // Modifiées ou inchangées
  for (const [id, toMc] of toMap) {
    const fromMc = fromMap.get(id);
    if (!fromMc) continue;

    const changes: string[] = [];

    if (fromMc.measure.title.trim() !== toMc.measure.title.trim())
      changes.push(`Titre : « ${fromMc.measure.title} » → « ${toMc.measure.title} »`);

    if ((fromMc.measure.body ?? "").trim() !== (toMc.measure.body ?? "").trim())
      changes.push("Corps : modifié");

    for (const cap of CAP_LABELS) {
      const fv = fromMc.measure.costing[cap].display;
      const tv = toMc.measure.costing[cap].display;
      if (fv !== tv) changes.push(`${CAP_NAMES[cap]} : ${fv} → ${tv}`);
    }

    if (
      fromMc.bloc.id !== toMc.bloc.id ||
      fromMc.chapter.id !== toMc.chapter.id ||
      fromMc.intention.id !== toMc.intention.id
    ) {
      changes.push(
        `Déplacée : ${fromMc.bloc.title} › ${fromMc.chapter.title} → ${toMc.bloc.title} › ${toMc.chapter.title}`,
      );
    }

    entries.push({
      id,
      status: changes.length > 0 ? "modified" : "unchanged",
      title: toMc.measure.title,
      changes,
      bloc: toMc.bloc.title,
      chapter: toMc.chapter.title,
      intention: toMc.intention.title,
    });
  }

  // Tri : supprimées → modifiées → ajoutées → inchangées
  const ORDER: Record<MeasureDiffEntry["status"], number> = {
    removed: 0,
    modified: 1,
    added: 2,
    unchanged: 3,
  };
  entries.sort((a, b) => ORDER[a.status] - ORDER[b.status]);

  const stats = {
    added: entries.filter((e) => e.status === "added").length,
    removed: entries.filter((e) => e.status === "removed").length,
    modified: entries.filter((e) => e.status === "modified").length,
    unchanged: entries.filter((e) => e.status === "unchanged").length,
  };

  return { structural, measures: entries, stats };
}

/** Normalise une chaîne de version (retire tout préfixe "v" parasite). */
export function normalizeVersion(raw: string): string {
  const cleaned = raw.trim().replace(/^v+/i, "");
  const n = Number.parseFloat(cleaned);
  if (!Number.isFinite(n) || n < 0) return "0.1";
  const rounded = Math.round(n * 100) / 100;
  return rounded % 1 === 0 ? `${rounded}.0` : String(rounded);
}

/** Incrément strictement positif d'une version avec arrondi sur 2 décimales max. */
export function nextVersion(current: string, increment: number): string {
  if (!Number.isFinite(increment) || increment <= 0 || increment > 100) {
    throw new Error("L'incrément de version doit être strictement positif.");
  }
  const cleaned = current.trim().replace(/^v+/i, "");
  const parsed = Number.parseFloat(cleaned);
  const base = Number.isFinite(parsed) && parsed >= 0 ? parsed : 0.0;
  const next = Math.round((base + increment) * 100) / 100;
  return next % 1 === 0 ? `${next}.0` : String(next);
}
