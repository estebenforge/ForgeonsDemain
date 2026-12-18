import type { Bloc, Chapter, Intention, Measure, PropositionPayload } from "@/types";

// Mutations pures et immuables de l'arbre d'un programme (Bloc[]).
// Partagées par les stores (persistance) et l'éditeur (état local) pour garantir
// une seule et même logique. Aucune fusion automatique, aucun écrasement caché :
// on remplace le nœud ciblé par sa version patchée, le reste est recopié tel quel.

/** Champs d'une mesure modifiables depuis l'éditeur (dont statut éditorial et provenance). */
export type MeasurePatch = Partial<
  Pick<
    Measure,
    | "title"
    | "body"
    | "status"
    | "costing"
    | "budgetV2"
    | "ecologieV2"
    | "relations"
    | "smart"
    | "stars"
    | "copiedFrom"
    | "reuses"
    | "sources"
  >
>;

/** Un bloc et un chapitre : titre + introduction facultative (+ provenance/réutilisation). */
export type BlocPatch = Partial<
  Pick<Bloc, "title" | "intro" | "copiedFrom" | "reuses" | "sources">
>;
export type ChapterPatch = Partial<
  Pick<Chapter, "title" | "intro" | "copiedFrom" | "reuses" | "sources">
>;

/** Champs d'une intention modifiables depuis l'éditeur (dont la mesure clé). */
export type IntentionPatch = Partial<
  Pick<Intention, "title" | "sens" | "keyMeasureId" | "copiedFrom" | "reuses" | "sources">
>;

export function applyMeasurePatch(
  blocs: Bloc[],
  measureId: string,
  patch: MeasurePatch,
): Bloc[] {
  return mapMeasures(blocs, (m) =>
    m.id === measureId ? { ...m, ...patch } : m,
  );
}

export function applyIntentionPatch(
  blocs: Bloc[],
  intentionId: string,
  patch: IntentionPatch,
): Bloc[] {
  return mapIntentions(blocs, (it) =>
    it.id === intentionId ? { ...it, ...patch } : it,
  );
}

export function applyBlocPatch(
  blocs: Bloc[],
  blocId: string,
  patch: BlocPatch,
): Bloc[] {
  return blocs.map((b) => (b.id === blocId ? { ...b, ...patch } : b));
}

export function applyChapterPatch(
  blocs: Bloc[],
  chapterId: string,
  patch: ChapterPatch,
): Bloc[] {
  return blocs.map((b) => ({
    ...b,
    chapters: b.chapters.map((c) =>
      c.id === chapterId ? { ...c, ...patch } : c,
    ),
  }));
}

// ── Localisation, détachement, déplacement, suppression ─────────────────────

export type NodeKind = "bloc" | "chapter" | "intention" | "measure";

/** Type de parent attendu pour chaque type de nœud (null = racine du programme). */
const PARENT_TYPE: Record<NodeKind, NodeKind | null> = {
  measure: "intention",
  intention: "chapter",
  chapter: "bloc",
  bloc: null,
};

export type LocatedNode =
  | { kind: "bloc"; node: Bloc }
  | { kind: "chapter"; node: Chapter }
  | { kind: "intention"; node: Intention }
  | { kind: "measure"; node: Measure };

type Removed = LocatedNode;

/** Retourne l'id du bloc parent contenant `nodeId` (ou `nodeId` lui-même si c'est un bloc). */
export function findBlocIdForNode(blocs: Bloc[], nodeId: string): string | null {
  for (const b of blocs) {
    if (b.id === nodeId) return b.id;
    for (const c of b.chapters) {
      if (c.id === nodeId) return b.id;
      for (const it of c.intentions) {
        if (it.id === nodeId) return b.id;
        for (const m of it.measures) {
          if (m.id === nodeId) return b.id;
        }
      }
    }
  }
  return null;
}

/** Retrouve un nœud (et son type) par son id, sans le retirer. Sert au fork. */
export function findNode(blocs: Bloc[], id: string): LocatedNode | null {
  for (const b of blocs) {
    if (b.id === id) return { kind: "bloc", node: b };
    for (const c of b.chapters) {
      if (c.id === id) return { kind: "chapter", node: c };
      for (const it of c.intentions) {
        if (it.id === id) return { kind: "intention", node: it };
        for (const m of it.measures) if (m.id === id) return { kind: "measure", node: m };
      }
    }
  }
  return null;
}

/** Type d'un nœud par son id (et rien si introuvable). */
export function locateKind(blocs: Bloc[], id: string): NodeKind | null {
  for (const b of blocs) {
    if (b.id === id) return "bloc";
    for (const c of b.chapters) {
      if (c.id === id) return "chapter";
      for (const it of c.intentions) {
        if (it.id === id) return "intention";
        for (const m of it.measures) if (m.id === id) return "measure";
      }
    }
  }
  return null;
}

/** Retire un nœud (avec tout son sous-arbre) et le renvoie. Sert au déplacement ET à la suppression. */
function detach(blocs: Bloc[], id: string): { blocs: Bloc[]; removed: Removed | null } {
  const bi = blocs.findIndex((b) => b.id === id);
  if (bi >= 0) {
    return { blocs: blocs.filter((b) => b.id !== id), removed: { kind: "bloc", node: blocs[bi] } };
  }
  let removed: Removed | null = null;
  const next = blocs.map((b) => {
    const ci = b.chapters.findIndex((c) => c.id === id);
    if (ci >= 0) {
      removed = { kind: "chapter", node: b.chapters[ci] };
      return { ...b, chapters: b.chapters.filter((c) => c.id !== id) };
    }
    return {
      ...b,
      chapters: b.chapters.map((c) => {
        const ii = c.intentions.findIndex((it) => it.id === id);
        if (ii >= 0) {
          removed = { kind: "intention", node: c.intentions[ii] };
          return { ...c, intentions: c.intentions.filter((it) => it.id !== id) };
        }
        return {
          ...c,
          intentions: c.intentions.map((it) => {
            const mi = it.measures.findIndex((m) => m.id === id);
            if (mi >= 0) {
              removed = { kind: "measure", node: it.measures[mi] };
              return { ...it, measures: it.measures.filter((m) => m.id !== id) };
            }
            return it;
          }),
        };
      }),
    };
  });
  return { blocs: next, removed };
}

/** Insère un nœud juste avant `overId`, au bon niveau. */
function insertBefore(blocs: Bloc[], kind: NodeKind, overId: string, node: Removed["node"]): Bloc[] {
  const spliceInto = <T extends { id: string }>(list: T[], item: T): T[] => {
    const idx = list.findIndex((x) => x.id === overId);
    if (idx < 0) return list;
    const arr = [...list];
    arr.splice(idx, 0, item);
    return arr;
  };
  if (kind === "bloc") return spliceInto(blocs, node as Bloc);
  if (kind === "chapter")
    return blocs.map((b) => ({ ...b, chapters: spliceInto(b.chapters, node as Chapter) }));
  if (kind === "intention")
    return blocs.map((b) => ({
      ...b,
      chapters: b.chapters.map((c) => ({ ...c, intentions: spliceInto(c.intentions, node as Intention) })),
    }));
  return mapIntentions(blocs, (it) => ({ ...it, measures: spliceInto(it.measures, node as Measure) }));
}

/** Range un nœud à la fin du conteneur `containerId` (du bon type). */
function appendInto(blocs: Bloc[], kind: NodeKind, containerId: string, node: Removed["node"]): Bloc[] {
  if (kind === "chapter") return insertChapter(blocs, containerId, node as Chapter);
  if (kind === "intention") return insertIntention(blocs, containerId, node as Intention);
  if (kind === "measure") return insertMeasure(blocs, containerId, node as Measure);
  return blocs; // un bloc n'a pas de conteneur au-dessus
}

/**
 * Déplace `activeId` selon `overId` :
 * - même type que la cible → inséré à sa place (réordre ou déplacement inter-parents) ;
 * - cible = conteneur du bon type (mesure→intention, intention→chapitre, chapitre→bloc) → rangé dedans.
 * Renvoie null si le geste est invalide (types incompatibles). Aucun cycle possible :
 * la hiérarchie de types est stricte et à sens unique.
 */
export function moveNode(blocs: Bloc[], activeId: string, overId: string): Bloc[] | null {
  if (activeId === overId) return null;
  const aKind = locateKind(blocs, activeId);
  const oKind = locateKind(blocs, overId);
  if (!aKind || !oKind) return null;

  if (aKind === oKind) {
    const { blocs: without, removed } = detach(blocs, activeId);
    if (!removed) return null;
    return normalizeKeyMeasures(insertBefore(without, aKind, overId, removed.node));
  }
  if (PARENT_TYPE[aKind] === oKind) {
    const { blocs: without, removed } = detach(blocs, activeId);
    if (!removed) return null;
    return normalizeKeyMeasures(appendInto(without, aKind, overId, removed.node));
  }
  return null;
}

/** Supprime un nœud (et son sous-arbre). */
export function removeNode(blocs: Bloc[], id: string): Bloc[] {
  return normalizeKeyMeasures(detach(blocs, id).blocs);
}

/**
 * Applique le contenu d'une proposition acceptée à l'arbre. C'est la seule
 * façon d'intégrer une contribution : décision humaine du propriétaire, jamais
 * de fusion automatique. Chaque application crée une nouvelle version de l'arbre.
 */
export function applyPropositionPayload(
  blocs: Bloc[],
  payload: PropositionPayload,
): Bloc[] {
  switch (payload.kind) {
    case "nouvelle-mesure": {
      // Ajout d'une mesure → l'intention d'accueil et ses ancêtres perdent la
      // mention « piochée dans » (composition modifiée).
      let next = addMeasureTree(blocs, payload.intentionId, payload.measure);
      if (payload.suggestKey) {
        next = applyIntentionPatch(next, payload.intentionId, {
          keyMeasureId: payload.measure.id,
        });
      }
      return next;
    }
    case "modifier-mesure": {
      // Modifier le contenu d'une mesure (titre/corps/chiffrage) → elle et ses
      // ancêtres se détachent, sauf si SEUL le chiffrage change.
      const next = applyMeasurePatch(blocs, payload.measureId, payload.patch);
      const onlyCosting =
        payload.patch.title === undefined && payload.patch.body === undefined;
      return onlyCosting ? next : detachChain(next, payload.measureId);
    }
    case "nouvelle-intention":
      // Ajout d'une intention → le chapitre d'accueil et ses ancêtres se détachent.
      return addIntentionTree(blocs, payload.chapterId, payload.intention);
    case "modifier-sens":
      // Éditer « le sens » d'une intention conserve la mention (adaptation locale).
      return applyIntentionPatch(blocs, payload.intentionId, { sens: payload.sens });
  }
}

/**
 * Garantit qu'une intention ne pointe une mesure clé que si celle-ci est bien
 * dans ses mesures (sinon on retombe sur la 1re mesure, ou null si vide) — utile
 * après un déplacement ou une suppression.
 */
export function normalizeKeyMeasures(blocs: Bloc[]): Bloc[] {
  return mapIntentions(blocs, (it) => {
    const ids = it.measures.map((m) => m.id);
    if (it.keyMeasureId && ids.includes(it.keyMeasureId)) return it;
    return { ...it, keyMeasureId: ids[0] ?? null };
  });
}

// ── Insertions (append-only : on ajoute, on n'écrase jamais) ────────────────

export function insertBloc(blocs: Bloc[], bloc: Bloc): Bloc[] {
  return [...blocs, bloc];
}

export function insertChapter(
  blocs: Bloc[],
  blocId: string,
  chapter: Chapter,
): Bloc[] {
  return blocs.map((b) =>
    b.id === blocId ? { ...b, chapters: [...b.chapters, chapter] } : b,
  );
}

export function insertIntention(
  blocs: Bloc[],
  chapterId: string,
  intention: Intention,
): Bloc[] {
  return blocs.map((b) => ({
    ...b,
    chapters: b.chapters.map((c) =>
      c.id === chapterId
        ? { ...c, intentions: [...c.intentions, intention] }
        : c,
    ),
  }));
}

export function insertMeasure(
  blocs: Bloc[],
  intentionId: string,
  measure: Measure,
): Bloc[] {
  return mapIntentions(blocs, (it) =>
    it.id === intentionId
      ? { ...it, measures: [...it.measures, measure] }
      : it,
  );
}

// ── Provenance « piochée dans » : propagation et détachement ────────────────
// Règle produit : un nœud garde sa mention « piochée dans » tant qu'il reste une
// copie fidèle de sa source. Une opération qui rompt la fidélité (ajout/retrait
// d'enfant, renommage d'une mesure) efface la mention sur le nœud concerné ET sur
// tous ses ANCÊTRES — jamais sur les frères ni les autres branches. Ajuster un
// chiffrage, un corps, une intention ou une description ne rompt PAS la fidélité.

/** Chaîne d'ids du nœud jusqu'au bloc (inclus) : [nœud, …, chapitre, bloc]. */
export function chainIds(blocs: Bloc[], id: string): string[] {
  for (const b of blocs) {
    if (b.id === id) return [b.id];
    for (const c of b.chapters) {
      if (c.id === id) return [c.id, b.id];
      for (const it of c.intentions) {
        if (it.id === id) return [it.id, c.id, b.id];
        for (const m of it.measures) if (m.id === id) return [m.id, it.id, c.id, b.id];
      }
    }
  }
  return [];
}

/** Efface la provenance (`copiedFrom`) des nœuds dont l'id est dans `ids`. */
export function clearProvenanceOn(blocs: Bloc[], ids: Iterable<string>): Bloc[] {
  const set = new Set(ids);
  const strip = <T extends { id: string; copiedFrom?: unknown }>(n: T): T =>
    set.has(n.id) && n.copiedFrom ? { ...n, copiedFrom: undefined } : n;
  return blocs.map((b) =>
    strip({
      ...b,
      chapters: b.chapters.map((c) =>
        strip({
          ...c,
          intentions: c.intentions.map((it) =>
            strip({ ...it, measures: it.measures.map(strip) }),
          ),
        }),
      ),
    }),
  );
}

/** Détache un nœud ET ses ancêtres (renommage d'une mesure : elle + intention/chapitre/bloc). */
export function detachChain(blocs: Bloc[], id: string): Bloc[] {
  return clearProvenanceOn(blocs, chainIds(blocs, id));
}

/** Détache uniquement les ancêtres d'un nœud (le nœud lui-même est conservé/supprimé à part). */
export function detachAncestors(blocs: Bloc[], id: string): Bloc[] {
  return clearProvenanceOn(blocs, chainIds(blocs, id).slice(1));
}

// Ajouts qui rompent la fidélité du conteneur : on insère PUIS on détache le
// conteneur et ses ancêtres (no-op si aucun n'était pioché). Partagés par les
// stores et l'éditeur pour une logique unique.
export function addMeasureTree(blocs: Bloc[], intentionId: string, measure: Measure): Bloc[] {
  return detachChain(insertMeasure(blocs, intentionId, measure), intentionId);
}
export function addIntentionTree(blocs: Bloc[], chapterId: string, intention: Intention): Bloc[] {
  return detachChain(insertIntention(blocs, chapterId, intention), chapterId);
}
export function addChapterTree(blocs: Bloc[], blocId: string, chapter: Chapter): Bloc[] {
  return detachChain(insertChapter(blocs, blocId, chapter), blocId);
}

export function mapMeasures(blocs: Bloc[], fn: (m: Measure) => Measure): Bloc[] {
  return blocs.map((b) => ({
    ...b,
    chapters: b.chapters.map((c) => ({
      ...c,
      intentions: c.intentions.map((it) => ({
        ...it,
        measures: it.measures.map(fn),
      })),
    })),
  }));
}

export function mapIntentions(
  blocs: Bloc[],
  fn: (it: Intention) => Intention,
): Bloc[] {
  return blocs.map((b) => ({
    ...b,
    chapters: b.chapters.map((c) => ({
      ...c,
      intentions: c.intentions.map(fn),
    })),
  }));
}
