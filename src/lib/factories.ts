import type {
  Bloc,
  Chapter,
  IndicativeCosting,
  Intention,
  Measure,
  Program,
} from "@/types";

// Fabriques de nouveaux nœuds pour l'éditeur. L'ID est généré une seule fois
// (côté client) puis le même objet est envoyé à la persistance — l'état local et
// la base restent cohérents.

function uid(prefix: string): string {
  const rnd =
    typeof crypto !== "undefined" && "randomUUID" in crypto
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${prefix}-${rnd}`;
}

/** Chiffrage indicatif vierge — 5 champs séparés, rien d'additionné. */
function emptyCosting(): IndicativeCosting {
  return {
    budget: { display: "Non chiffré" },
    co2: { display: "n/a" },
    sols: { display: "n/a" },
    biodiversite: { display: "≈" },
    eau: { display: "n/a" },
  };
}

export function newBloc(): Bloc {
  return { id: uid("b"), title: "Nouveau bloc", chapters: [] };
}

export function newChapter(): Chapter {
  return { id: uid("c"), title: "Nouveau chapitre", intentions: [] };
}

export function newIntention(): Intention {
  return {
    id: uid("i"),
    title: "Nouvelle intention",
    sens: "",
    keyMeasureId: null,
    measures: [],
  };
}

export function newMeasure(): Measure {
  return {
    id: uid("m"),
    title: "Nouvelle mesure",
    body: "",
    stars: 0,
    costing: emptyCosting(),
    budgetV2: { status: "non_chiffre" },
  };
}

/** Nouveau programme vierge (privé). Le propriétaire est fixé à la création. */
export function newProgram(): Program {
  const id = uid("p");
  return {
    id,
    slug: `programme-${id.slice(2)}`,
    title: "Nouveau programme",
    ownerId: "",
    visibility: "prive",
    version: "0.1",
    avantPropos: "",
    resume: "Programme en cours de rédaction.",
    stars: 0,
    forks: 0,
    blocs: [],
  };
}
