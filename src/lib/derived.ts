import type { Bloc, Chapter, Intention, Measure, Program } from "@/types";

// Vues dérivées : elles RÉFÉRENCENT les mesures du programme, ne les dupliquent pas.
// Toute mise à jour d'une mesure se répercute automatiquement (source unique).

export interface MeasureContext {
  measure: Measure;
  bloc: Bloc;
  chapter: Chapter;
  intention: Intention;
  isKey: boolean;
}

/** Aplati toutes les mesures d'un tableau de blocs avec leur contexte (bloc, intention, ★). */
export function flattenMeasuresFromBlocs(blocs: Bloc[]): MeasureContext[] {
  const out: MeasureContext[] = [];
  for (const bloc of blocs) {
    for (const chapter of bloc.chapters) {
      for (const intention of chapter.intentions) {
        for (const measure of intention.measures) {
          out.push({
            measure,
            bloc,
            chapter,
            intention,
            isKey: intention.keyMeasureId === measure.id,
          });
        }
      }
    }
  }
  return out;
}

/** Aplati toutes les mesures d'un programme avec leur contexte (bloc, intention, ★). */
export function flattenMeasures(program: Program): MeasureContext[] {
  return flattenMeasuresFromBlocs(program.blocs);
}

/** Top mesures d'un programme, classé par popularité (étoiles). */
export function topMeasuresByStars(program: Program): MeasureContext[] {
  return flattenMeasures(program).sort((a, b) => b.measure.stars - a.measure.stars);
}

/** Total de crédibilité (attestations « atteste ») d'une mesure. */
export function attesteCount(m: Measure): number {
  return m.attestations?.atteste ?? 0;
}

/** Classé par crédibilité (attestations) — signal distinct des étoiles. */
export function topMeasuresByAttestations(program: Program): MeasureContext[] {
  return flattenMeasures(program).sort(
    (a, b) => attesteCount(b.measure) - attesteCount(a.measure),
  );
}
