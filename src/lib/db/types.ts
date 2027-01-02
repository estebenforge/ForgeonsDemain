import type {
  AttestationAspect,
  AttestationRecord,
  AttestationStance,
  AttestationTargetType,
  Bloc,
  Chapter,
  CitizenBudget,
  CitizenBudgetRole,
  CitizenMeasureOverride,
  Costing,
  Evaluation,
  Intention,
  InvitationLink,
  MacroBudget,
  Measure,
  Membership,
  NotificationItem,
  NotificationType,
  Organization,
  OrganizationMember,
  OrganizationRole,
  PremiersJoursPhase,
  Program,
  ProgramGovernance,
  ProgramVersion,
  Proposition,
  PropositionState,
  PropositionVote,
  Role,
  Simulation,
  Source,
  Thread,
  ThreadComment,
  ThreadScope,
  ThreadStatus,
  ThreadTargetType,
  User,
  Visibility,
  VoteValue,
} from "@/types";
import type {
  MeasureRelationItem,
  MeasureRelationType,
} from "@/lib/chiffrage/v2/types";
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

export interface ApiTokenRecord {
  id: string;
  userId: string;
  name: string;
  prefix: string;
  lastUsedAt?: string | null;
  expiresAt?: string | null;
  revokedAt?: string | null;
  createdAt: string;
}

export type ProgramVersionSummary = Omit<
  ProgramVersion,
  "blocs" | "avantPropos" | "macroBudget"
>;

export interface DataStore {
  /** Vérifie la connectivité de la base de données (/api/health). */
  ping(): Promise<boolean>;

  listPrograms(): Promise<Program[]>;
  /** Uniquement les programmes avec visibility === "public" (jamais de brouillons privés). */
  listPublicPrograms(): Promise<Program[]>;
  /** Projection légère (sans arbre) des slugs publics pour sitemap.xml. */
  listPublicProgramSlugs(): Promise<Array<{ slug: string; updatedAt?: string }>>;
  /** Programmes où `userId` est propriétaire ou membre, avec son rôle (1 requête SQL, zéro N+1). */
  listUserPrograms(userId: string): Promise<Array<{ program: Program; role: Role }>>;
  /** Résumé ultra-léger (sans arbre) des programmes d'un utilisateur pour /api/v1/me. */
  listUserProgramSummaries(userId: string): Promise<
    Array<{
      id: string;
      slug: string;
      title: string;
      visibility: Visibility;
      version: string;
      role: Role;
    }>
  >;
  getProgramBySlug(slug: string): Promise<Program | null>;
  getProgramById(id: string): Promise<Program | null>;

  /** Crée un programme et rattache `ownerId` comme propriétaire (membership). */
  createProgram(program: Program, ownerId: string): Promise<void>;

  /** Met à jour les métadonnées d'un programme (titre, résumé, visibilité, organisation). */
  updateProgram(
    programId: string,
    patch: {
      title?: string;
      resume?: string;
      visibility?: Visibility;
      organizationId?: string | null;
    },
  ): Promise<void>;

  /** Met à jour les règles d'adoption / vote d'un programme. */
  updateProgramGovernance(
    programId: string,
    governance: ProgramGovernance,
  ): Promise<void>;

  /**
   * Supprime un programme et toutes ses lignes liées (adhésions, chiffrages,
   * simulations, évaluations, propositions). Action réservée au propriétaire.
   */
  deleteProgram(programId: string): Promise<void>;

  getUser(id: string): Promise<User | null>;
  getUserByEmail(email: string): Promise<User | null>;
  /** Met à jour le nom d'affichage public d'un utilisateur. */
  updateUserName(userId: string, name: string): Promise<User | null>;
  /**
   * Efface les données personnelles d'un compte (RGPD art. 17) :
   * supprime comptes OAuth, clés API, notifications, brouillons privés et adhésions ;
   * supprime la ligne User si aucune contribution publique historique, sinon l'anonymise.
   */
  deleteUserAccount(userId: string): Promise<{ mode: "deleted" | "anonymized" }>;
  /** Crée ou relie un utilisateur OAuth vérifié (table oauth_accounts + users). */
  upsertOAuthUser(input: OAuthUserInput): Promise<User>;
  /** Crée ou récupère un utilisateur après vérification d'un lien magique email. */
  upsertEmailUser(email: string, name?: string): Promise<User>;
  /** Enregistre un jeton de vérification hashé (SHA-256) pour un identifiant email. */
  createVerificationToken(identifier: string, tokenHash: string, expires: Date): Promise<void>;
  /** Consomme atomiquement un jeton valide (non expiré). Retourne true si valide. */
  consumeVerificationToken(identifier: string, tokenHash: string): Promise<boolean>;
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
  updatePropositionState(
    id: string,
    state: PropositionState,
    meta?: { decidedById?: string; refusalReason?: string; voteClosesAt?: string | null },
  ): Promise<void>;
  /** Transition atomique d'état (retourne false si déjà dans un autre état, anti double-adoption). */
  tryTransitionPropositionState(
    id: string,
    allowedFrom: PropositionState[],
    to: PropositionState,
    meta?: { decidedById?: string; refusalReason?: string; voteClosesAt?: string | null },
  ): Promise<boolean>;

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

  /** Suppressions unitaires atomiques (évite de réécrire tout l'arbre en concurrence). */
  deleteBloc(programId: string, blocId: string): Promise<boolean>;
  deleteChapter(programId: string, chapterId: string): Promise<boolean>;
  deleteIntention(programId: string, intentionId: string): Promise<boolean>;
  deleteMeasure(programId: string, measureId: string): Promise<boolean>;

  /** Mise à jour transactionnelle en lot de plusieurs mesures (API batch). */
  batchUpdateMeasures(
    programId: string,
    updates: Array<{ measureId: string; patch: MeasurePatch }>,
  ): Promise<number>;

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
  /** Liste légère des versions (sans charger les gros snapshots JSON en RAM). */
  listVersionSummaries(programId: string): Promise<ProgramVersionSummary[]>;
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

  // ── Organisations / Partis (Sprint 2) ─────────────────────────────────────
  createOrganization(input: {
    name: string;
    slug: string;
    description?: string;
    websiteUrl?: string;
    adminUserId: string;
  }): Promise<Organization>;
  getOrganizationBySlug(slug: string): Promise<Organization | null>;
  getOrganizationById(id: string): Promise<Organization | null>;
  listUserOrganizations(userId: string): Promise<(Organization & { myRole: OrganizationRole })[]>;
  listOrganizationMembers(organizationId: string): Promise<OrganizationMember[]>;
  listOrganizationPrograms(organizationId: string, includePrivate: boolean): Promise<Program[]>;
  getOrganizationRole(organizationId: string, userId: string): Promise<OrganizationRole | null>;

  // ── Référents par Bloc (Commissions) ──────────────────────────────────────
  listBlocReferents(programId: string): Promise<Record<string, string[]>>;
  setBlocReferents(blocId: string, userIds: string[]): Promise<void>;
  getUserScopedBlocIds(programId: string, userId: string): Promise<string[]>;

  // ── Liens d'invitation (/rejoindre/[code]) ────────────────────────────────
  createInvitationLink(input: {
    programId: string;
    role: Role;
    scopedBlocIds: string[];
    createdById: string;
    expiresAt: Date;
    maxUses?: number | null;
  }): Promise<InvitationLink>;
  getInvitationLinkByCode(code: string): Promise<InvitationLink | null>;
  listProgramInvitationLinks(programId: string): Promise<InvitationLink[]>;
  revokeInvitationLink(id: string, programId: string): Promise<void>;
  redeemInvitationLink(
    code: string,
    userId: string,
  ): Promise<{ ok: true; programId: string; programSlug: string } | { ok: false; error: string }>;

  // ── Forum & Débats contextuels (2 niveaux) ────────────────────────────────
  listThreads(
    programId: string,
    opts: { includeInternal: boolean; targetType?: ThreadTargetType; targetId?: string },
  ): Promise<Thread[]>;
  countThreadsByTarget(
    programId: string,
    includeInternal: boolean,
  ): Promise<Record<string, number>>;
  getThread(id: string): Promise<Thread | null>;
  createThread(input: {
    programId: string;
    authorId: string;
    title: string;
    body: string;
    scope: ThreadScope;
    targetType?: ThreadTargetType | null;
    targetId?: string | null;
  }): Promise<Thread>;
  updateThread(
    id: string,
    patch: {
      status?: ThreadStatus;
      pinned?: boolean;
      resolvedById?: string | null;
      convertedPropositionId?: string | null;
    },
  ): Promise<void>;
  listComments(threadId: string): Promise<ThreadComment[]>;
  createComment(input: {
    threadId: string;
    authorId: string;
    parentId?: string | null;
    body: string;
  }): Promise<ThreadComment>;
  moderateComment(
    threadId: string,
    commentId: string,
    isModerated: boolean,
  ): Promise<void>;

  // ── Notifications in-app ──────────────────────────────────────────────────
  createNotification(input: {
    userId: string;
    actorId?: string | null;
    programId?: string | null;
    type: NotificationType;
    title: string;
    body?: string | null;
    linkUrl?: string | null;
  }): Promise<void>;
  listNotifications(userId: string, limit?: number): Promise<NotificationItem[]>;
  countUnreadNotifications(userId: string): Promise<number>;
  markNotificationRead(notificationId: string, userId: string): Promise<void>;
  markAllNotificationsRead(userId: string): Promise<void>;

  // ── Liens entre mesures (Sprint 3 : financée par, dépend de, en tension) ──
  addMeasureRelation(input: {
    programId: string;
    sourceMeasureId: string;
    targetMeasureId: string;
    type: MeasureRelationType;
    note?: string;
  }): Promise<MeasureRelationItem>;
  removeMeasureRelation(programId: string, relationId: string): Promise<void>;

  // ── Publication, Embargo, Étoiles, Forks, Premiers jours & Attestations (Sprint 4) ──
  publishVersion(
    programId: string,
    versionId: string,
    makePublic?: boolean,
  ): Promise<void>;
  generatePreviewToken(
    programId: string,
    ttlHours?: number,
  ): Promise<{ token: string; expiresAt: string }>;
  revokePreviewToken(programId: string): Promise<void>;
  verifyPreviewToken(programId: string, rawToken: string): Promise<boolean>;

  toggleStar(
    userId: string,
    targetType: "program" | "measure",
    targetId: string,
  ): Promise<{ starred: boolean; count: number }>;
  listUserStarredIds(
    userId: string,
    targetType: "program" | "measure",
    targetIds: string[],
  ): Promise<string[]>;

  forkProgram(
    sourceProgramId: string,
    newOwnerId: string,
    newTitle?: string,
  ): Promise<Program>;

  savePremiersJours(
    programId: string,
    items: { measureId: string; phase: PremiersJoursPhase; vehicule: string }[],
  ): Promise<void>;

  listAttestations(
    programId: string,
    opts?: { targetType?: AttestationTargetType; targetId?: string },
  ): Promise<AttestationRecord[]>;
  upsertAttestation(input: {
    programId: string;
    programVersionId?: string;
    auditorId: string;
    targetType: AttestationTargetType;
    targetId: string;
    aspect: AttestationAspect;
    stance: AttestationStance;
    rationale: string;
    sources?: Source[];
  }): Promise<AttestationRecord>;
  deleteAttestation(
    programId: string,
    attestationId: string,
    userId: string,
  ): Promise<void>;

  // ── Jetons API personnels (REST API v1) ───────────────────────────────────
  createApiToken(input: {
    userId: string;
    name: string;
    prefix: string;
    tokenHash: string;
    expiresAt?: Date | null;
  }): Promise<ApiTokenRecord>;
  listApiTokens(userId: string): Promise<ApiTokenRecord[]>;
  resolveApiTokenUser(tokenHash: string): Promise<User | null>;
  revokeApiToken(tokenId: string, userId: string): Promise<void>;
}
