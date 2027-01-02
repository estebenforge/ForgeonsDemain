import type { Bloc, Chapter, Intention, Measure, Provenance } from "@/types";

// Clonage d'un sous-arbre pour le fork (« piocher dans un autre programme »).
// Règles :
//  - chaque nœud copié reçoit un NOUVEL id (copie indépendante, append-only) ;
//  - la mention « piochée dans » (`copiedFrom`) est estampillée sur CHAQUE nœud
//    copié (bloc, chapitre, intention, mesure), créditant sa propre source —
//    ainsi, forker un bloc marque toutes ses mesures ;
//  - les signaux propres à la source sont remis à zéro : étoiles, attestations,
//    compteur de réutilisation (`reuses`) ;
//  - la mesure clé ★ d'une intention est re-mappée vers le nouvel id de mesure.

/** Source d'un fork : de quoi construire les références de provenance. */
export interface ForkSource {
  slug: string;
  programTitle: string;
}

function freshId(prefix: string): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

function prov(
  kind: "bloc" | "chapitre" | "intention" | "mesure",
  originalId: string,
  src: ForkSource,
): Provenance {
  return {
    sourceRef: `forgeons://${kind}/${originalId}@${src.slug}`,
    programTitle: src.programTitle,
  };
}

/** Copie d'une mesure : nouvel id, étoiles/attestations/réutilisation effacées, chiffrage v2 + sources + provenance préservés. */
export function cloneMeasure(m: Measure, src: ForkSource): Measure {
  return {
    id: freshId("m"),
    title: m.title,
    body: m.body,
    stars: 0,
    ...(m.status ? { status: m.status } : {}),
    costing: structuredClone(m.costing),
    ...(m.budgetV2 ? { budgetV2: structuredClone(m.budgetV2) } : {}),
    ...(m.ecologieV2 ? { ecologieV2: structuredClone(m.ecologieV2) } : {}),
    ...(m.smart ? { smart: structuredClone(m.smart) } : {}),
    ...(m.sources && m.sources.length > 0 ? { sources: structuredClone(m.sources) } : {}),
    copiedFrom: prov("mesure", m.id, src),
  };
}

/** Copie d'une intention avec ses mesures (mesure clé re-mappée sur le nouvel id). */
export function cloneIntention(it: Intention, src: ForkSource): Intention {
  const idMap = new Map<string, string>();
  const measures = it.measures.map((m) => {
    const copy = cloneMeasure(m, src);
    idMap.set(m.id, copy.id);
    return copy;
  });
  return {
    id: freshId("i"),
    title: it.title,
    sens: it.sens,
    keyMeasureId: it.keyMeasureId ? idMap.get(it.keyMeasureId) ?? null : null,
    measures,
    ...(it.sources && it.sources.length > 0 ? { sources: structuredClone(it.sources) } : {}),
    copiedFrom: prov("intention", it.id, src),
  };
}

/** Copie d'un chapitre avec ses intentions. */
export function cloneChapter(c: Chapter, src: ForkSource): Chapter {
  return {
    id: freshId("c"),
    title: c.title,
    ...(c.intro ? { intro: c.intro } : {}),
    intentions: c.intentions.map((it) => cloneIntention(it, src)),
    ...(c.sources && c.sources.length > 0 ? { sources: structuredClone(c.sources) } : {}),
    copiedFrom: prov("chapitre", c.id, src),
  };
}

/** Copie d'un bloc avec ses chapitres. */
export function cloneBloc(b: Bloc, src: ForkSource): Bloc {
  return {
    id: freshId("b"),
    title: b.title,
    ...(b.intro ? { intro: b.intro } : {}),
    chapters: b.chapters.map((c) => cloneChapter(c, src)),
    ...(b.sources && b.sources.length > 0 ? { sources: structuredClone(b.sources) } : {}),
    copiedFrom: prov("bloc", b.id, src),
  };
}
