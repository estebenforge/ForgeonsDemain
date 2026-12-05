import type {
  Bloc,
  Chapter,
  CitizenBudget,
  CitizenBudgetRole,
  CitizenMeasureOverride,
  Costing,
  Evaluation,
  Intention,
  MacroBudget,
  Measure,
  Membership,
  Program,
  ProgramVersion,
  Proposition,
  PropositionState,
  PropositionVote,
  Role,
  Simulation,
  User,
  Visibility,
  VoteValue,
} from "@/types";
import type {
  BlocPatch,
  ChapterPatch,
  IntentionPatch,
  MeasurePatch,
} from "./tree-ops";

// Interface d'accès aux données. L'application parle À CETTE INTERFACE, jamais
// directement à un fournisseur (voir CLAUDE.md : couche abstraite, choix réversible
// entre Neon/D1/autre). L'implémentation en mémoire (données factices) satisfait le
// même contrat que satisfera plus tard un adaptateur Postgres/SQLite.
export interface OAuthUserInput {
  provider: string;
  providerAccountId: string;
  email: string;
  name: string;
  image?: string | null;
  emailVerified: Date | null;
}

export interface DataStore {
  /** Vérifie la connectivité de la base de données (/api/health). */
  ping(): Promise<boolean>;

  listPrograms(): Promise<Program[]>;
  /** Uniquement les programmes avec visibility === "public" (jamais de brouillons privés). */
  listPublicPrograms(): Promise<Program[]>;
  getProgramBySlug(slug: string): Promise<Program | null>;
  getProgramById(id: string): Promise<Program | null>;

  /** Crée un programme et rattache `ownerId` comme propriétaire (membership). */
  createProgram(program: Program, ownerId: string): Promise<void>;

  /** Met à jour les métadonnées d'un programme (titre, résumé, visibilité). */
  updateProgram(
    programId: string,
    patch: { title?: string; resume?: string; visibility?: Visibility },
  ): Promise<void>;

  /**
   * Supprime un programme et toutes ses lignes liées (adhésions, chiffrages,
   * simulations, évaluations, propositions). Action réservée au propriétaire.
   */
  deleteProgram(programId: string): Promise<void>;

  getUser(id: string): Promise<User | null>;
  getUserByEmail(email: string): Promise<User | null>;
  /** Crée ou relie un utilisateur OAuth vérifié (table oauth_accounts + users). */
  upsertOAuthUser(input: OAuthUserInput): Promise<User>;
  listUsers(): Promise<User[]>;

  /** Rôle d'un utilisateur sur un programme (null s'il n'est pas membre). */
  getRole(programId: string, userId: string): Promise<Role | null>;
  listMemberships(programId: string): Promise<Membership[]>;

  /** Chiffrages d'ensemble (officiel + alternatifs), par nature (budget/écologie). */
  listCostings(programId: string, kind: Costing["kind"]): Promise<Costing[]>;
  getOfficialCosting(
    programId: string,
    kind: Costing["kind"],
  ): Promise<Costing | null>;

  listSimulations(
    programId: string,
    kind: Simulation["kind"],
  ): Promise<Simulation[]>;
  listEvaluations(
    programId: string,
    kind: Evaluation["kind"],
  ): Promise<Evaluation[]>;

  listPropositions(programId: string): Promise<Proposition[]>;
  getProposition(id: string): Promise<Proposition | null>;

  /** Crée une proposition (numéro attribué automatiquement). */
  createProposition(
    proposition: Omit<Proposition, "number">,
  ): Promise<Proposition>;
  updatePropositionState(id: string, state: PropositionState): Promise<void>;

  /** Enregistre ou remplace le vote d'un utilisateur sur une proposition. */
  castVote(propositionId: string, userId: string, vote: VoteValue): Promise<void>;
  /** Tous les votes d'une proposition. */
  listVotes(propositionId: string): Promise<PropositionVote[]>;
  /** Vote d'un utilisateur précis (null = pas encore voté). */
  getUserVote(propositionId: string, userId: string): Promise<VoteValue | null>;

  /** Ajoute un rôle à un utilisateur s'il n'en a pas déjà un (ex. contributeur mérité). */
  ensureMembership(
    programId: string,
    userId: string,
    role: Role,
  ): Promise<void>;

  /** Change le rôle d'un membre existant ou crée le membership s'il n'existe pas. */
  setMemberRole(programId: string, userId: string, role: Role): Promise<void>;

  /** Retire un membre du programme. */
  removeMember(programId: string, userId: string): Promise<void>;

  // ── Écritures (éditeur) ───────────────────────────────────────────────────
  // Modifient l'arbre du programme (source de vérité). Le propriétaire fait foi ;
  // ces écritures sont directes (rôle propriétaire/collaborateur), distinctes du
  // flux de proposition qui, lui, ne fusionne jamais automatiquement.
  updateMeasure(
    programId: string,
    measureId: string,
    patch: MeasurePatch,
  ): Promise<void>;
  updateIntention(
    programId: string,
    intentionId: string,
    patch: IntentionPatch,
  ): Promise<void>;
  updateBloc(programId: string, blocId: string, patch: BlocPatch): Promise<void>;
  updateChapter(
    programId: string,
    chapterId: string,
    patch: ChapterPatch,
  ): Promise<void>;

  // Ajouts de nœuds (append-only). Le nœud est construit en amont (id inclus)
  // et inséré tel quel sous son parent.
  addBloc(programId: string, bloc: Bloc): Promise<void>;
  addChapter(programId: string, blocId: string, chapter: Chapter): Promise<void>;
  addIntention(
    programId: string,
    chapterId: string,
    intention: Intention,
  ): Promise<void>;
  addMeasure(
    programId: string,
    intentionId: string,
    measure: Measure,
  ): Promise<void>;

  /**
   * Remplace l'arbre complet d'un programme. Primitive des changements
   * structurels du brouillon par le propriétaire (réordonnancement, déplacement,
   * suppression). Distinct du flux de proposition (qui, lui, ne fusionne jamais
   * automatiquement).
   */
  replaceBlocs(programId: string, blocs: Bloc[]): Promise<void>;

  /** Met à jour l'avant-propos (récit d'ouverture) du programme. */
  updateAvantPropos(programId: string, avantPropos: string): Promise<void>;

  /** Met à jour le macro-budget éditable du programme (base + paramètres + projection). */
  updateMacroBudget(programId: string, macroBudget: MacroBudget): Promise<void>;

  /** Épingle une simulation citoyenne comme référence sur les pages budget/empreinte. */
  setPinnedCitizenBudget(programId: string, budgetId: string | null): Promise<void>;

  // ── Versioning (historique des commits) ──────────────────────────────────────
  /** Sauvegarde un snapshot du programme comme nouvelle version commitée. */
  commitVersion(version: ProgramVersion): Promise<void>;
  /** Liste toutes les versions d'un programme (plus récente en premier). */
  listVersions(programId: string): Promise<ProgramVersion[]>;
  /** Récupère une version spécifique par son id. */
  getVersion(id: string): Promise<ProgramVersion | null>;

  // ── Simulations citoyennes ────────────────────────────────────────────────
  createCitizenBudget(data: {
    id: string;
    programId: string;
    programSlug: string;
    ownerId: string;
    title: string;
    description?: string;
  }): Promise<CitizenBudget>;
  getCitizenBudget(id: string): Promise<CitizenBudget | null>;
  listCitizenBudgets(programId: string): Promise<CitizenBudget[]>;
  updateCitizenBudget(
    id: string,
    patch: {
      title?: string;
      description?: string;
      macro?: MacroBudget | null;
      overrides?: Record<string, CitizenMeasureOverride>;
    },
  ): Promise<void>;
  deleteCitizenBudget(id: string): Promise<void>;
  getCitizenBudgetRole(budgetId: string, userId: string): Promise<CitizenBudgetRole | null>;
  listCitizenBudgetMembers(
    budgetId: string,
  ): Promise<{ userId: string; role: CitizenBudgetRole }[]>;
  addCitizenBudgetMember(
    budgetId: string,
    userId: string,
    role: CitizenBudgetRole,
  ): Promise<void>;
  removeCitizenBudgetMember(budgetId: string, userId: string): Promise<void>;
}
