import type {
  MeasureBudgetV2,
  MeasureEcologyV2,
  MeasureRelationItem,
  CitizenMeasureOverrideV2,
} from "@/lib/chiffrage/v2/types";

// Modèle de données de Forgeons Demain.
// Entités du concept (voir concept-plateforme-programmes.md et CLAUDE.md).
// Ces types décrivent le domaine ; la persistance est abstraite derrière src/lib/db.

// ── Utilisateurs & rôles ────────────────────────────────────────────────────

export type Badge = "candidat" | "expert" | "association" | "anonyme";

export interface User {
  id: string;
  name: string;
  /** E-mail (sert à relier une connexion OAuth GitHub/Google à ce compte). */
  email?: string;
  /** Badge de vérification. `verified` distingue un badge attesté d'un simple auto-déclaré. */
  badge: Badge;
  verified: boolean;
}

/** Un rôle par utilisateur et par programme. */
export type Role =
  | "proprietaire"
  | "collaborateur"
  | "gestionnaire_budget"
  | "referent"
  | "moderateur"
  | "contributeur"
  | "auditeur";

export type OrganizationRole = "admin" | "membre";

export interface Organization {
  id: string;
  slug: string;
  name: string;
  description?: string;
  logoUrl?: string;
  websiteUrl?: string;
  verified: boolean;
  createdAt: string;
}

export interface OrganizationMember {
  organizationId: string;
  userId: string;
  role: OrganizationRole;
  joinedAt: string;
}

export type MeasureStatus =
  | "idee"
  | "redaction"
  | "a_chiffrer"
  | "relecture"
  | "validee";

export type VoteMode = "COUNT" | "PERCENT";
export type PropositionsPolicy = "membres_uniquement" | "ouvert_a_tous";

export interface ProgramGovernance {
  voteMode: VoteMode;
  voteThresholdCount: number;
  voteThresholdPercent: number;
  voteMinVoters?: number | null;
  voteDurationDays?: number | null;
  propositionsPolicy: PropositionsPolicy;
}

export interface Membership {
  programId: string;
  userId: string;
  role: Role;
}

// ── Double chiffrage indicatif (au niveau de la mesure) ─────────────────────
// ⚠ Indicatif seulement : jamais additionné. L'équilibre réel est sur les pages
// Budget et Empreinte (chiffrage d'ensemble). € et écologie ne sont jamais fusionnés.

/** Source ou citation associée à n'importe quel nœud de l'arbre du programme. */
export interface Source {
  label: string;
  url?: string;
}

/** Un capital écologique porte sa propre valeur d'affichage (parfois qualitative). */
export interface CapitalValue {
  /** Chaîne affichée telle quelle (ex. « − 3,1 Mt », « + léger », « ≈ », « n/a »). */
  display: string;
  /** Valeur numérique optionnelle (dans l'unité du capital) si connue. */
  value?: number;
}

export interface IndicativeCosting {
  /** Budget en €/an (indicatif). */
  budget: CapitalValue;
  co2: CapitalValue;
  sols: CapitalValue;
  biodiversite: CapitalValue;
  eau: CapitalValue;
}

/** Objectif SMART optionnel attaché à une mesure (distinct du chiffrage). */
export interface SmartObjective {
  indicateur: string;
  valeurCible: string;
  echeance: string;
  pointDepart?: string;
}

// ── Hiérarchie d'un programme ───────────────────────────────────────────────

/**
 * Provenance d'un nœud piocher ailleurs (snapshot indépendant + crédit). Le
 * même modèle sert à tous les niveaux forkables (mesure, intention, chapitre,
 * bloc) : on garde le graphe « dérivé de » sans dépendre de Git.
 */
export interface Provenance {
  /** Référence de la source, ex. `forgeons://intention/i-42@france-sociale-2027`. */
  sourceRef: string;
  programTitle: string;
}

export interface Measure {
  id: string;
  title: string;
  body: string;
  /** Statut éditorial interne (atelier de parti). */
  status?: MeasureStatus;
  /** Étoiles = popularité (jamais validation des chiffres). */
  stars: number;
  costing: IndicativeCosting;
  /** Chiffrage budgétaire structuré v2 (euros canoniques, nature, horizon, fourchette). */
  budgetV2?: MeasureBudgetV2;
  /** Écologie v2 : grille Budget Vert (6 axes / 5 états non compensables) + physique optionnel. */
  ecologieV2?: MeasureEcologyV2;
  /** Liens typés vers d'autres mesures (financée par, dépend de, en tension avec). */
  relations?: MeasureRelationItem[];
  smart?: SmartObjective;
  /** Provenance si la mesure a été piochée ailleurs (snapshot + crédit). */
  copiedFrom?: Provenance;
  /** Nombre de fois où cette mesure a été forkée ailleurs (graphe « dérivé de »). */
  reuses?: number;
  /** Compteurs d'attestations d'auditeurs (crédibilité), distincts des étoiles. */
  attestations?: { atteste: number; conteste: number };
  /** Sources et citations associées à cette mesure. */
  sources?: Source[];
}

export interface Intention {
  id: string;
  title: string;
  /** « Le sens » — le pourquoi de l'intention (obligatoire). */
  sens: string;
  /** Mesure clé ★ : une seule par intention. */
  keyMeasureId: string | null;
  measures: Measure[];
  /** Provenance si l'intention (avec ses mesures) a été piochée ailleurs. */
  copiedFrom?: Provenance;
  /** Nombre de fois où cette intention a été forkée ailleurs. */
  reuses?: number;
  /** Sources et citations associées à cette intention. */
  sources?: Source[];
}

export interface Chapter {
  id: string;
  title: string;
  /** Introduction facultative du chapitre (un avant-propos dédié, sans chiffrage). */
  intro?: string;
  intentions: Intention[];
  /** Provenance si le chapitre (avec son contenu) a été pioché ailleurs. */
  copiedFrom?: Provenance;
  /** Nombre de fois où ce chapitre a été forké ailleurs. */
  reuses?: number;
  /** Sources et citations associées à ce chapitre. */
  sources?: Source[];
}

export interface Bloc {
  id: string;
  title: string;
  /** Introduction facultative du bloc (un avant-propos dédié, sans chiffrage). */
  intro?: string;
  chapters: Chapter[];
  /** Provenance si le bloc (avec son contenu) a été pioché ailleurs. */
  copiedFrom?: Provenance;
  /** Nombre de fois où ce bloc a été forké ailleurs. */
  reuses?: number;
  /** Sources et citations associées à ce bloc. */
  sources?: Source[];
}

export type Visibility = "prive" | "public";

/** Unité d'affichage/projection du macro-budget. */
export type BudgetUnite = "€" | "k€" | "M€" | "Md€";

/**
 * Macro-budget éditable d'un programme : une « somme bête » des mesures (côté €)
 * combinée à une base de référence (dépenses/recettes) et à de grands paramètres
 * économiques (inflation, croissance), projetée sur une période choisie. Modèle
 * délibérément simple et transparent (déterministe) — distinct du chiffrage
 * d'ensemble par postes. Jamais fusionné avec l'écologie.
 */
export interface SavedMacroScenarioV3 {
  id: string;
  label: string;
  regime: "standard" | "tension" | "rupture_monetaire";
  croissanceReelleTendancielle: number;
  inflationTendancielle: number;
  spreadShockBps: number;
  inflationShock: number;
  growthShock: number;
  multiplierScale: number;
  maturiteMoyenneDetteAnnees: number;
  partDetteIndexeeInflation: number;
}

export interface BudgetVigilancePoint {
  id: string;
  severity: "info" | "warning" | "critical";
  title: string;
  detail: string;
}

export interface MacroBudget {
  /** Base annuelle de référence, exprimée dans `unite`. */
  depensesReference: number;
  recettesReference: number;
  /** Paramètres macro en fraction/an (0.02 = 2 %/an). */
  inflation: number;
  croissance: number;
  /** Horizon de projection en années (1, 2, 5…). */
  periodeAnnees: number;
  /** Unité d'affichage et de saisie de la base de référence. */
  unite: BudgetUnite;
  /** Scénarios macroéconomiques v3 configurés sur ce programme. */
  scenarios?: SavedMacroScenarioV3[];
  /** Points de vigilance personnalisés (si défini, remplace les alertes automatiques du bandeau). */
  vigilancePoints?: BudgetVigilancePoint[];
}

export interface Program {
  id: string;
  slug: string;
  title: string;
  ownerId: string;
  organizationId?: string;
  visibility: Visibility;
  version: string;
  publishedVersionId?: string;
  publishedAt?: string;
  hasActivePreviewToken?: boolean;
  previewTokenExpiresAt?: string;
  governance?: ProgramGovernance;
  avantPropos: string;
  /** Résumé court pour la découverte. */
  resume: string;
  stars: number;
  forks: number;
  forkedFrom?: string;
  blocs: Bloc[];
  /** Séquence « Premiers jours de mandat » : ordonnancement de mesures existantes. */
  premiersJours?: PremiersJours;
  /** Macro-budget éditable (somme des mesures + base + paramètres, projeté). */
  macroBudget?: MacroBudget;
  /** Simulation citoyenne mise en avant par le propriétaire du programme. */
  pinnedCitizenBudgetId?: string;
}

/** Snapshot d'un programme à un instant T (version commitée). */
export interface ProgramVersion {
  id: string;
  programId: string;
  version: string;       // "1.0", "1.05", "2.0"
  blocs: Bloc[];
  avantPropos: string;
  macroBudget?: MacroBudget;
  message?: string;      // message de commit optionnel
  isPublished?: boolean;
  createdBy: string;     // userId
  createdAt: string;
}

// ── Chiffrage d'ensemble (pages Budget & Empreinte) ─────────────────────────
// Construit globalement, jamais par addition de mesures. Le chiffrage du
// propriétaire fait foi ; des chiffrages alternatifs restent visibles à côté.

export interface Attestations {
  atteste: number;
  conteste: number;
}

/** Un poste budgétaire d'ensemble (entrée brute du moteur déterministe). */
export interface BudgetPoste {
  id: string;
  label: string;
  kind: "depense" | "recette" | "redeploiement";
  /** Montant en Md€/an (donnée d'activité auditée). */
  montantParAn: number;
  attestations?: Attestations;
}

export interface BudgetHypotheses {
  croissance: number;
  inflation: number;
  prixCarbone: number;
  elasticiteEmploi: number;
}

/** Un poste d'impact écologique — un même poste peut être + sur un capital et − sur un autre. */
export interface EcologiePoste {
  id: string;
  label: string;
  co2: CapitalValue;
  sols: CapitalValue;
  biodiversite: CapitalValue;
  eau: CapitalValue;
  attestations?: Attestations;
}

export type CostingKind = "budget" | "ecologie";

/** Chiffrage d'ensemble d'un programme (officiel ou alternatif). */
export interface Costing {
  id: string;
  programId: string;
  kind: CostingKind;
  isOfficial: boolean;
  methodologyVersion: string;
  authorId: string;
  authorLabel: string;
  budget?: {
    postes: BudgetPoste[];
    hypotheses: BudgetHypotheses;
  };
  ecologie?: {
    postes: EcologiePoste[];
    hypotheses: string[];
  };
}

/** Simulation alternative de la communauté (votable). */
export interface Simulation {
  id: string;
  programId: string;
  kind: CostingKind;
  label: string;
  /** Résumé affiché (ex. « solde − 12 Md », « sols 0 ha »). */
  resume: string;
  votes: number;
}

/** Évaluation indépendante publiée par un tiers (institut, collectif), comparable à l'officiel. */
export interface Evaluation {
  id: string;
  programId: string;
  kind: CostingKind;
  authorLabel: string;
  authorBadge?: Badge;
  resume: string;
  isReference?: boolean;
}

// ── Propositions (« pull requests », sans fusion automatique) ────────────────

export type PropositionState =
  | "proposee"
  | "en-revue"
  | "en-vote"
  | "acceptee"
  | "refusee"
  | "retiree";

export type PropositionKind =
  | "nouvelle-mesure"
  | "modifier-mesure"
  | "nouvelle-intention"
  | "modifier-sens";

/**
 * Contenu fonctionnel d'une proposition — ce qui sera appliqué à l'arbre si le
 * propriétaire accepte. Discriminé par le type de proposition.
 */
export type PropositionPayload =
  | { kind: "nouvelle-mesure"; intentionId: string; measure: Measure; suggestKey: boolean }
  | {
      kind: "modifier-mesure";
      measureId: string;
      patch: Partial<Pick<Measure, "title" | "body" | "costing">>;
    }
  | { kind: "nouvelle-intention"; chapterId: string; intention: Intention }
  | { kind: "modifier-sens"; intentionId: string; sens: string };

export interface Proposition {
  id: string;
  number: number;
  programId: string;
  kind: PropositionKind;
  targetLabel: string;
  authorId: string;
  state: PropositionState;
  createdLabel: string;
  avant?: string;
  apres?: string;
  impact?: string;
  refusalReason?: string;
  voteClosesAt?: string;
  sourceThreadId?: string;
  attestations?: Attestations;
  stars?: number;
  /** Contenu proposé (appliqué à l'acceptation). Optionnel pour compat héritée. */
  payload?: PropositionPayload;
}

export type VoteValue = "oui" | "non";

export interface PropositionVote {
  propositionId: string;
  userId: string;
  vote: VoteValue;
}

// ── Simulations citoyennes ──────────────────────────────────────────────────
// Chaque utilisateur peut créer sa propre simulation budget/écologie sur n'importe
// quel programme public. Le propriétaire de la simulation peut nommer des contributeurs
// (édition libre) ; lui seul peut supprimer. Distinct des propositions (pas de fusion).

/** Override citoyen sur une mesure (v2 Budget + Budget Vert sans ecoScore). */
export interface CitizenMeasureOverride {
  /** Surcharge structurée v2 (recommandée). */
  v2?: CitizenMeasureOverrideV2;
  /** Champs hérités conservés uniquement en lecture de compatibilité. */
  budgetValue?: number;
  budgetDisplay?: string;
  co2Value?: number;
  solsValue?: number;
  eauValue?: number;
}

export type CitizenBudgetRole = "proprietaire" | "contributeur";

/** Simulation citoyenne d'un programme : macro-budget alternatif + overrides par mesure. */
export interface CitizenBudget {
  id: string;
  programId: string;
  programSlug: string;
  ownerId: string;
  title: string;
  description?: string;
  /** Paramètres macro alternatifs (remplacent ceux du programme pour cette simulation). */
  macro?: MacroBudget;
  /** Overrides indexés par measureId. Les mesures non surchargées gardent la valeur officielle. */
  overrides: Record<string, CitizenMeasureOverride>;
  createdAt: string;
}

// ── Vues dérivées ───────────────────────────────────────────────────────────

export type PremiersJoursPhase = "jour-1" | "semaine-1" | "cent-jours";

export interface PremiersJoursItem {
  measureId?: string;
  label: string;
  vehicule: string;
  blocLabel: string;
  isKey?: boolean;
}

export interface PremiersJours {
  phases: Record<PremiersJoursPhase, PremiersJoursItem[]>;
}

// ── Invitations, Débats / Forum & Notifications (Sprint 2) ──────────────────

export type InvitationScope = "organization" | "program";

export interface InvitationLink {
  id: string;
  code: string;
  scope: InvitationScope;
  organizationId?: string;
  programId?: string;
  organizationRole?: OrganizationRole;
  programRole?: Role;
  scopedBlocIds: string[];
  createdById: string;
  expiresAt: string;
  maxUses?: number | null;
  useCount: number;
  revokedAt?: string | null;
  createdAt: string;
}

export type ThreadTargetType = "bloc" | "chapter" | "intention" | "measure" | "proposition";
export type ThreadScope = "interne" | "public";
export type ThreadStatus = "ouvert" | "resolu" | "verrouille";

export interface Thread {
  id: string;
  programId: string;
  authorId: string;
  title: string;
  body: string;
  targetType?: ThreadTargetType | null;
  targetId?: string | null;
  scope: ThreadScope;
  status: ThreadStatus;
  pinned: boolean;
  resolvedById?: string | null;
  resolvedAt?: string | null;
  convertedPropositionId?: string | null;
  commentCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface ThreadComment {
  id: string;
  threadId: string;
  authorId: string;
  parentId?: string | null;
  body: string;
  isModerated: boolean;
  createdAt: string;
  updatedAt: string;
}

export type NotificationType =
  | "proposition_creee"
  | "proposition_vote"
  | "proposition_seuil_atteint"
  | "proposition_adoptee"
  | "proposition_refusee"
  | "thread_reponse"
  | "mention"
  | "attestation_ajoutee"
  | "invitation_acceptee"
  | "role_modifie";

export interface NotificationItem {
  id: string;
  userId: string;
  actorId?: string | null;
  programId?: string | null;
  type: NotificationType;
  title: string;
  body?: string | null;
  linkUrl?: string | null;
  readAt?: string | null;
  createdAt: string;
}

// ── Attestations d'auditeurs v1 (Sprint 4) ──────────────────────────────────

export type AttestationTargetType = "program" | "measure";
export type AttestationAspect = "budget" | "ecologie";
export type AttestationStance = "atteste" | "reserve" | "conteste";

export interface AttestationRecord {
  id: string;
  programId: string;
  programVersionId: string;
  versionLabel?: string;
  auditorId: string;
  auditorName?: string;
  auditorBadge?: Badge;
  auditorVerified?: boolean;
  targetType: AttestationTargetType;
  targetId: string;
  aspect: AttestationAspect;
  stance: AttestationStance;
  methodologyVersion: string;
  rationale: string;
  sources: Source[];
  createdAt: string;
  updatedAt: string;
}
