import type {
  CapitalValue,
  Costing,
  Evaluation,
  IndicativeCosting,
  Membership,
  Program,
  Proposition,
  Simulation,
  User,
} from "@/types";

// Données factices (MVP : « arborescence avec données factices, sans backend »).
// Reprises fidèlement des wireframes : programme « Transition & Territoires » de
// C. Martin. Ces objets alimentent le store en mémoire ; le jour où l'on branche
// une vraie base, ils deviennent un simple jeu de seed SQL — l'app ne change pas.

// ── Utilisateurs ────────────────────────────────────────────────────────────

export const USERS: User[] = [
  { id: "u-martin", name: "C. Martin", email: "c.martin@example.org", badge: "candidat", verified: true },
  { id: "u-dubois", name: "L. Dubois", email: "l.dubois@example.org", badge: "anonyme", verified: false },
  { id: "u-sociale", name: "Coll. France Sociale", email: "contact@france-sociale.org", badge: "expert", verified: true },
  // Comptes sans aucun droit au départ (badge non certifié). Servent à tester
  // l'absence d'accès et la création d'un programme (le créateur en devient
  // propriétaire — un compte non certifié peut donc éditer SON programme).
  { id: "u-observ", name: "O. Observateur", email: "o.observateur@example.org", badge: "anonyme", verified: false },
  { id: "u-fondateur", name: "F. Fondateur", email: "f.fondateur@example.org", badge: "anonyme", verified: false },
];

// Rôles (un par utilisateur et par programme). Le propriétaire fait foi et écrit
// directement ; le collaborateur aussi. Contributeur/auditeur ne modifient pas
// l'arbre (ils passent par les propositions / attestations).
export const MEMBERSHIPS: Membership[] = [
  { programId: "p-transition", userId: "u-martin", role: "proprietaire" },
  { programId: "p-transition", userId: "u-dubois", role: "contributeur" },
  { programId: "p-sociale", userId: "u-sociale", role: "proprietaire" },
];

// Helpers de construction du chiffrage indicatif (par mesure).
function cap(display: string, value?: number): CapitalValue {
  return value === undefined ? { display } : { display, value };
}
function indic(
  budget: CapitalValue,
  co2: CapitalValue,
  sols: CapitalValue,
  biodiversite: CapitalValue,
  eau: CapitalValue,
): IndicativeCosting {
  return { budget, co2, sols, biodiversite, eau };
}

// ── Programme 1 : Transition & Territoires ──────────────────────────────────

const transition: Program = {
  id: "p-transition",
  slug: "transition-territoires",
  title: "Transition & Territoires",
  ownerId: "u-martin",
  visibility: "public",
  version: "v0.7",
  stars: 1284,
  forks: 14,
  resume: "Programme écologiste territorial — 4 blocs, 68 mesures.",
  avantPropos:
    "Un cap clair : engager la bifurcation écologique par les territoires, sans " +
    "opposer fin du mois et fin du monde. Ce programme articule sobriété, justice " +
    "sociale et souveraineté énergétique. Il assume ses chiffres — budget d'un côté, " +
    "empreinte écologique multi-capitaux de l'autre — et invite à la contradiction " +
    "publique plutôt qu'au slogan.",
  blocs: [
    {
      id: "b-ecologie",
      title: "Écologie",
      intro:
        "Le bloc écologie porte le cœur de la bifurcation : sortir du fossile, " +
        "préserver les milieux et sécuriser l'eau et les sols. Chaque chapitre y " +
        "décline un levier concret, avec ses arbitrages assumés.",
      chapters: [
        {
          id: "c-energie",
          title: "Énergie",
          intro:
            "L'énergie est le premier poste d'émissions et de facture. Ce chapitre " +
            "vise une trajectoire de sobriété et de renouvelables maîtrisés.",
          intentions: [
            {
              id: "i-fossile",
              title: "Sortir des énergies fossiles",
              sens:
                "Le pourquoi de l'intention : notre dépendance au fossile est à la " +
                "fois un risque climatique, une facture qui pèse sur les ménages et " +
                "une vulnérabilité géopolitique. Sortir du fossile, c'est protéger le " +
                "pouvoir d'achat et le climat en même temps. Les mesures qui suivent " +
                "déclinent ce cap : rénover, remplacer, produire propre.",
              keyMeasureId: "m-renov",
              measures: [
                {
                  id: "m-renov",
                  title: "Rénovation massive du bâti",
                  body:
                    "Plan national de rénovation thermique des passoires énergétiques, " +
                    "avec accompagnement des ménages (reste à charge nul pour les plus " +
                    "modestes) et filière artisanale territorialisée.",
                  stars: 312,
                  attestations: { atteste: 4, conteste: 1 },
                  costing: indic(
                    cap("− 12 Md €/an", -12),
                    cap("− 9 Mt", -9),
                    cap("0", 0),
                    cap("+ léger"),
                    cap("n/a"),
                  ),
                  smart: {
                    indicateur: "Passoires thermiques rénovées",
                    valeurCible: "700 000 / an",
                    echeance: "d'ici 2030",
                    pointDepart: "380 000 / an (2025)",
                  },
                },
                {
                  id: "m-fioul",
                  title: "Interdire la vente de chaudières au fioul dès 2027",
                  body:
                    "Fin de la commercialisation des chaudières au fioul, avec prime " +
                    "de dépose et articulation avec la rénovation.",
                  stars: 37,
                  attestations: { atteste: 3, conteste: 1 },
                  costing: indic(
                    cap("− 0,9 Md €/an", -0.9),
                    cap("− 3,1 Mt", -3.1),
                    cap("0", 0),
                    cap("+ léger"),
                    cap("n/a"),
                  ),
                },
                {
                  id: "m-enr2040",
                  title: "100 % ENR à l'horizon 2040",
                  body:
                    "Trajectoire de programmation pluriannuelle vers un mix 100 % " +
                    "énergies renouvelables en 2040.",
                  stars: 96,
                  attestations: { atteste: 2, conteste: 2 },
                  costing: indic(
                    cap("− 4 Md €/an", -4),
                    cap("− 26 Mt", -26),
                    cap("≈", 0),
                    cap("≈"),
                    cap("≈"),
                  ),
                },
                {
                  id: "m-bouclier",
                  title: "Bouclier tarifaire ciblé",
                  body:
                    "Bouclier tarifaire réservé aux ménages modestes, articulé avec la " +
                    "sobriété plutôt qu'un gel généralisé des prix.",
                  stars: 54,
                  copiedFrom: {
                    sourceRef: "forgeons://mesure/bouclier@france-sociale-2027",
                    programTitle: "France Sociale 2027",
                  },
                  costing: indic(
                    cap("− 2 Md €/an", -2),
                    cap("≈", 0),
                    cap("0", 0),
                    cap("n/a"),
                    cap("n/a"),
                  ),
                },
              ],
            },
            {
              id: "i-mobilites",
              title: "Mobilités bas-carbone",
              sens:
                "Rendre la mobilité décarbonée désirable et accessible partout, y " +
                "compris dans les territoires peu denses où la voiture reste une " +
                "nécessité. La gratuité et le report modal sont des leviers de justice " +
                "sociale autant que d'écologie.",
              keyMeasureId: "m-transports",
              measures: [
                {
                  id: "m-transports",
                  title: "Gratuité des transports régionaux",
                  body:
                    "Gratuité des trains express régionaux et des cars interurbains, " +
                    "financée par la fiscalité écologique.",
                  stars: 288,
                  attestations: { atteste: 2, conteste: 0 },
                  costing: indic(
                    cap("− 3,5 Md €/an", -3.5),
                    cap("− 2 Mt", -2),
                    cap("0", 0),
                    cap("+"),
                    cap("n/a"),
                  ),
                },
              ],
            },
          ],
        },
        {
          id: "c-biodiversite",
          title: "Biodiversité",
          intentions: [
            {
              id: "i-milieux",
              title: "Préserver les milieux",
              sens:
                "L'eau et les sols sont des communs vitaux et non substituables. " +
                "Préserver les milieux, c'est refuser de compenser une perte de " +
                "biodiversité par un gain ailleurs : chaque capital compte pour lui-même.",
              keyMeasureId: "m-fonds",
              measures: [
                {
                  id: "m-fonds",
                  title: "Fonds eau & sols",
                  body:
                    "Fonds dédié à la renaturation, la désimperméabilisation et la " +
                    "protection de la ressource en eau, piloté avec les collectivités.",
                  stars: 255,
                  attestations: { atteste: 6, conteste: 0 },
                  costing: indic(
                    cap("− 1,5 Md €/an", -1.5),
                    cap("0", 0),
                    cap("− 1 600 ha", -1600),
                    cap("+ 2 pts", 2),
                    cap("+"),
                  ),
                },
                {
                  id: "m-enrsol",
                  title: "Réseau ENR au sol encadré",
                  body:
                    "Déploiement d'ENR au sol sur foncier dégradé en priorité, avec " +
                    "garde-fous sur l'artificialisation — un arbitrage assumé.",
                  stars: 41,
                  attestations: { atteste: 0, conteste: 2 },
                  costing: indic(
                    cap("− 1 Md €/an", -1),
                    cap("− 6 Mt", -6),
                    cap("+ 400 ha", 400),
                    cap("−"),
                    cap("≈"),
                  ),
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "b-fiscalite",
      title: "Fiscalité",
      chapters: [
        {
          id: "c-fisc-verte",
          title: "Fiscalité écologique",
          intentions: [
            {
              id: "i-carbone",
              title: "Une fiscalité carbone juste",
              sens:
                "Taxer le carbone sans punir les ménages : le produit de la fiscalité " +
                "carbone doit revenir aux ménages et financer la transition, pas " +
                "abonder le budget général.",
              keyMeasureId: "m-taxe",
              measures: [
                {
                  id: "m-taxe",
                  title: "Taxe carbone aux frontières",
                  body:
                    "Mécanisme d'ajustement carbone aux frontières pour protéger les " +
                    "productions décarbonées et lutter contre les fuites de carbone.",
                  stars: 132,
                  attestations: { atteste: 5, conteste: 0 },
                  costing: indic(
                    cap("+ 8 Md €/an", 8),
                    cap("− 3 Mt", -3),
                    cap("0", 0),
                    cap("≈"),
                    cap("n/a"),
                  ),
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "b-institutions",
      title: "Institutions",
      chapters: [
        {
          id: "c-democratie",
          title: "Démocratie",
          intentions: [
            {
              id: "i-participation",
              title: "Approfondir la participation citoyenne",
              sens:
                "La transition ne se décrète pas d'en haut. Des conventions " +
                "citoyennes territoriales et un droit d'initiative renforcé donnent " +
                "aux habitants prise sur les arbitrages.",
              keyMeasureId: "m-conventions",
              measures: [
                {
                  id: "m-conventions",
                  title: "Conventions citoyennes territoriales permanentes",
                  body:
                    "Institutionnaliser des conventions citoyennes tirées au sort à " +
                    "l'échelle régionale sur les grands arbitrages écologiques.",
                  stars: 77,
                  attestations: { atteste: 1, conteste: 0 },
                  costing: indic(
                    cap("− 0,2 Md €/an", -0.2),
                    cap("n/a"),
                    cap("0", 0),
                    cap("n/a"),
                    cap("n/a"),
                  ),
                },
              ],
            },
          ],
        },
      ],
    },
    {
      id: "b-social",
      title: "Social",
      chapters: [
        {
          id: "c-emploi",
          title: "Emploi & reconversion",
          intentions: [
            {
              id: "i-reconversion",
              title: "Sécuriser les reconversions",
              sens:
                "Aucune transition juste sans garantie pour les travailleurs des " +
                "secteurs en mutation : formation, revenu et accompagnement.",
              keyMeasureId: "m-secu",
              measures: [
                {
                  id: "m-secu",
                  title: "Sécurité sociale de la reconversion écologique",
                  body:
                    "Dispositif de maintien de revenu et de formation pour les " +
                    "salariés des filières en transition.",
                  stars: 63,
                  attestations: { atteste: 1, conteste: 1 },
                  costing: indic(
                    cap("− 5 Md €/an", -5),
                    cap("n/a"),
                    cap("0", 0),
                    cap("n/a"),
                    cap("n/a"),
                  ),
                },
              ],
            },
          ],
        },
      ],
    },
  ],
  premiersJours: {
    phases: {
      "jour-1": [
        { label: "Fin des chaudières fioul", vehicule: "Décret", blocLabel: "Écologie", isKey: true },
        { label: "Moratoire artificialisation", vehicule: "Circulaire", blocLabel: "Écologie" },
      ],
      "semaine-1": [
        { label: "Rénovation massive — plan", vehicule: "Projet de loi", blocLabel: "Écologie", isKey: true },
        { label: "Conférence eau & sols", vehicule: "Concertation", blocLabel: "Écologie" },
      ],
      "cent-jours": [
        { label: "Loi de finances rectificative", vehicule: "Loi", blocLabel: "Fiscalité" },
        { label: "100 % ENR — trajectoire", vehicule: "Programmation", blocLabel: "Écologie" },
      ],
    },
  },
};

// ── Programme 2 : France Sociale 2027 (pour la découverte) ──────────────────

const franceSociale: Program = {
  id: "p-sociale",
  slug: "france-sociale-2027",
  title: "France Sociale 2027",
  ownerId: "u-sociale",
  visibility: "public",
  version: "v1.2",
  stars: 942,
  forks: 8,
  resume: "Programme redistributif — 5 blocs, 91 mesures.",
  avantPropos:
    "Remettre la justice sociale au cœur de l'action publique : salaires, services " +
    "publics, fiscalité progressive. Un programme qui chiffre ses ambitions et les " +
    "confronte à leur empreinte écologique.",
  blocs: [
    {
      id: "sb-fiscalite",
      title: "Fiscalité",
      chapters: [
        {
          id: "sc-progressive",
          title: "Fiscalité progressive",
          intentions: [
            {
              id: "si-impot",
              title: "Rendre l'impôt plus progressif",
              sens:
                "Un impôt sur le revenu à davantage de tranches et une taxation du " +
                "capital rétablissent la progressivité et financent les services publics.",
              keyMeasureId: "sm-tranches",
              measures: [
                {
                  id: "sm-tranches",
                  title: "Impôt sur le revenu à 14 tranches",
                  body: "Barème plus progressif, sans hausse pour les revenus modestes.",
                  stars: 210,
                  attestations: { atteste: 3, conteste: 1 },
                  costing: indic(
                    cap("+ 22 Md €/an", 22),
                    cap("n/a"),
                    cap("0", 0),
                    cap("n/a"),
                    cap("n/a"),
                  ),
                },
              ],
            },
          ],
        },
      ],
    },
  ],
};

export const PROGRAMS: Program[] = [transition, franceSociale];

// ── Chiffrages d'ensemble (pages Budget & Empreinte) ────────────────────────

export const COSTINGS: Costing[] = [
  {
    id: "cost-budget-officiel",
    programId: "p-transition",
    kind: "budget",
    isOfficial: true,
    methodologyVersion: "v1",
    authorId: "u-martin",
    authorLabel: "Chiffrage officiel — du propriétaire",
    budget: {
      hypotheses: {
        croissance: 0.014,
        inflation: 0.02,
        prixCarbone: 90,
        elasticiteEmploi: 0.3,
      },
      postes: [
        { id: "bp-base-dep", label: "Dépenses courantes reconduites", kind: "depense", montantParAn: 170 },
        { id: "bp-renov", label: "Rénovation énergétique · dépense", kind: "depense", montantParAn: 12, attestations: { atteste: 3, conteste: 1 } },
        { id: "bp-base-rec", label: "Recettes fiscales reconduites", kind: "recette", montantParAn: 148 },
        { id: "bp-taxe", label: "Taxe carbone frontières · recette", kind: "recette", montantParAn: 8, attestations: { atteste: 5, conteste: 0 } },
        { id: "bp-niches", label: "Fin niches fossiles · redéploiement", kind: "redeploiement", montantParAn: 6, attestations: { atteste: 0, conteste: 2 } },
      ],
    },
  },
  {
    id: "cost-eco-officiel",
    programId: "p-transition",
    kind: "ecologie",
    isOfficial: true,
    methodologyVersion: "v1",
    authorId: "u-martin",
    authorLabel: "Chiffrage officiel",
    ecologie: {
      hypotheses: ["Facteurs ADEME 2025", "Périmètre France + importé", "Horizon 2030"],
      postes: [
        {
          id: "ep-renov",
          label: "Rénovation du bâti",
          co2: cap("− 9 Mt", -9),
          sols: cap("0", 0),
          biodiversite: cap("+"),
          eau: cap("n/a"),
          attestations: { atteste: 4, conteste: 0 },
        },
        {
          id: "ep-enrsol",
          label: "Réseau ENR au sol",
          co2: cap("− 6 Mt", -6),
          sols: cap("+ 400 ha", 400),
          biodiversite: cap("−"),
          eau: cap("≈"),
          attestations: { atteste: 0, conteste: 2 },
        },
        {
          id: "ep-trajectoire",
          label: "Trajectoire énergétique d'ensemble",
          co2: cap("− 26 Mt", -26),
          sols: cap("0", 0),
          biodiversite: cap("≈"),
          eau: cap("≈"),
        },
        {
          id: "ep-renature",
          label: "Renaturation & ZAN",
          co2: cap("0", 0),
          sols: cap("− 1 600 ha", -1600),
          biodiversite: cap("+ 2 pts", 2),
          eau: cap("≈"),
        },
      ],
    },
  },
];

// ── Simulations alternatives (communauté, votables) ─────────────────────────

export const SIMULATIONS: Simulation[] = [
  { id: "sim-b1", programId: "p-transition", kind: "budget", label: "Sans taxe frontières", resume: "solde − 12 Md", votes: 148 },
  { id: "sim-b2", programId: "p-transition", kind: "budget", label: "+ Revenu climat", resume: "solde − 9 Md", votes: 91 },
  { id: "sim-e1", programId: "p-transition", kind: "ecologie", label: "ENR toiture only (0 sol)", resume: "sols 0 ha", votes: 203 },
];

// ── Évaluations indépendantes (tiers) ───────────────────────────────────────

export const EVALUATIONS: Evaluation[] = [
  { id: "ev-b0", programId: "p-transition", kind: "budget", authorLabel: "Programme du candidat", resume: "− 4,2 Md", isReference: true },
  { id: "ev-b1", programId: "p-transition", kind: "budget", authorLabel: "Institut Budgétaire Citoyen", authorBadge: "expert", resume: "− 6,1 Md" },
  { id: "ev-b2", programId: "p-transition", kind: "budget", authorLabel: "Collectif Nos Finances", authorBadge: "association", resume: "− 3,4 Md" },
  { id: "ev-e0", programId: "p-transition", kind: "ecologie", authorLabel: "Programme du candidat", resume: "Mon chiffrage" },
  { id: "ev-e1", programId: "p-transition", kind: "ecologie", authorLabel: "The Shift Project", authorBadge: "expert", resume: "Référence officielle", isReference: true },
  { id: "ev-e2", programId: "p-transition", kind: "ecologie", authorLabel: "Réseau Action Climat", authorBadge: "association", resume: "afficher" },
  { id: "ev-e3", programId: "p-transition", kind: "ecologie", authorLabel: "Moyenne communauté · 312 votes", resume: "afficher" },
];

// ── Propositions ────────────────────────────────────────────────────────────

export const PROPOSITIONS: Proposition[] = [
  {
    id: "prop-218",
    number: 218,
    programId: "p-transition",
    kind: "modifier-mesure",
    targetLabel: "Fin des chaudières fioul",
    authorId: "u-dubois",
    state: "en-revue",
    createdLabel: "il y a 2 jours",
    avant: "échéance 2027",
    apres: "échéance 2026 · + prime",
    impact: "budget − 0,3 Md · CO₂ − 0,6 Mt · sols 0",
    attestations: { atteste: 2, conteste: 1 },
    stars: 18,
    payload: {
      kind: "modifier-mesure",
      measureId: "m-fioul",
      patch: {
        body:
          "Fin de la commercialisation des chaudières au fioul dès 2026 (au lieu de " +
          "2027), avec une prime de dépose renforcée et un accompagnement des ménages.",
      },
    },
  },
];
