-- CreateSchema
CREATE SCHEMA IF NOT EXISTS "public";

-- CreateEnum
CREATE TYPE "UserBadge" AS ENUM ('candidat', 'expert', 'association', 'anonyme');

-- CreateEnum
CREATE TYPE "OrganizationRole" AS ENUM ('admin', 'membre');

-- CreateEnum
CREATE TYPE "ProgramRole" AS ENUM ('proprietaire', 'collaborateur', 'referent', 'moderateur', 'contributeur', 'auditeur');

-- CreateEnum
CREATE TYPE "InvitationScope" AS ENUM ('organization', 'program');

-- CreateEnum
CREATE TYPE "Visibility" AS ENUM ('prive', 'public');

-- CreateEnum
CREATE TYPE "VoteMode" AS ENUM ('COUNT', 'PERCENT');

-- CreateEnum
CREATE TYPE "PropositionsPolicy" AS ENUM ('membres_uniquement', 'ouvert_a_tous');

-- CreateEnum
CREATE TYPE "MeasureStatus" AS ENUM ('idee', 'redaction', 'a_chiffrer', 'relecture', 'validee');

-- CreateEnum
CREATE TYPE "BudgetStatus" AS ENUM ('non_chiffre', 'sans_impact_budgetaire', 'chiffre');

-- CreateEnum
CREATE TYPE "BudgetKind" AS ENUM ('depense', 'recette', 'redeploiement');

-- CreateEnum
CREATE TYPE "BudgetHorizon" AS ENUM ('annuel', 'mandat', 'ponctuel');

-- CreateEnum
CREATE TYPE "BudgetUnit" AS ENUM ('EUR', 'KEUR', 'MEUR', 'MDEUR');

-- CreateEnum
CREATE TYPE "MeasureRelationType" AS ENUM ('financee_par', 'depend_de', 'en_tension_avec');

-- CreateEnum
CREATE TYPE "BudgetVertAxis" AS ENUM ('climat_attenuation', 'climat_adaptation', 'eau', 'economie_circulaire', 'pollutions', 'biodiversite_sols');

-- CreateEnum
CREATE TYPE "BudgetVertState" AS ENUM ('favorable', 'mixte', 'neutre', 'defavorable', 'non_evalue');

-- CreateEnum
CREATE TYPE "PremiersJoursPhase" AS ENUM ('jour_1', 'semaine_1', 'cent_jours');

-- CreateEnum
CREATE TYPE "ThreadTargetType" AS ENUM ('bloc', 'chapter', 'intention', 'measure', 'proposition');

-- CreateEnum
CREATE TYPE "ThreadScope" AS ENUM ('interne', 'public');

-- CreateEnum
CREATE TYPE "ThreadStatus" AS ENUM ('ouvert', 'resolu', 'verrouille');

-- CreateEnum
CREATE TYPE "PropositionKind" AS ENUM ('nouvelle_mesure', 'modifier_mesure', 'supprimer_mesure', 'nouvelle_intention', 'modifier_intention', 'nouveau_chapitre', 'modifier_chapitre', 'nouveau_bloc', 'modifier_bloc', 'modifier_avant_propos', 'modifier_chiffrage');

-- CreateEnum
CREATE TYPE "PropositionTargetType" AS ENUM ('program', 'bloc', 'chapter', 'intention', 'measure');

-- CreateEnum
CREATE TYPE "PropositionState" AS ENUM ('proposee', 'en_debat', 'en_vote', 'seuil_atteint', 'adoptee', 'refusee', 'retiree');

-- CreateEnum
CREATE TYPE "VoteValue" AS ENUM ('oui', 'non');

-- CreateEnum
CREATE TYPE "StarTargetType" AS ENUM ('program', 'measure');

-- CreateEnum
CREATE TYPE "CitizenBudgetRole" AS ENUM ('proprietaire', 'contributeur');

-- CreateEnum
CREATE TYPE "AttestationTargetType" AS ENUM ('program', 'measure');

-- CreateEnum
CREATE TYPE "AttestationAspect" AS ENUM ('budget', 'ecologie');

-- CreateEnum
CREATE TYPE "AttestationStance" AS ENUM ('atteste', 'reserve', 'conteste');

-- CreateEnum
CREATE TYPE "NotificationType" AS ENUM ('proposition_creee', 'proposition_vote', 'proposition_seuil_atteint', 'proposition_adoptee', 'proposition_refusee', 'thread_reponse', 'mention', 'attestation_ajoutee', 'invitation_acceptee', 'role_modifie');

-- CreateTable
CREATE TABLE "users" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "email" TEXT,
    "email_verified" TIMESTAMP(3),
    "image" TEXT,
    "badge" "UserBadge" NOT NULL DEFAULT 'anonyme',
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "users_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "oauth_accounts" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "provider" TEXT NOT NULL,
    "provider_account_id" TEXT NOT NULL,
    "refresh_token" TEXT,
    "access_token" TEXT,
    "expires_at" INTEGER,
    "token_type" TEXT,
    "scope" TEXT,
    "id_token" TEXT,
    "session_state" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "oauth_accounts_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "verification_tokens" (
    "identifier" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "expires" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "verification_tokens_pkey" PRIMARY KEY ("identifier","token")
);

-- CreateTable
CREATE TABLE "organizations" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "logo_url" TEXT,
    "website_url" TEXT,
    "verified" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "organizations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "organization_members" (
    "organization_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "OrganizationRole" NOT NULL DEFAULT 'membre',
    "joined_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "organization_members_pkey" PRIMARY KEY ("organization_id","user_id")
);

-- CreateTable
CREATE TABLE "invitation_links" (
    "id" TEXT NOT NULL,
    "code" TEXT NOT NULL,
    "scope" "InvitationScope" NOT NULL,
    "organization_id" TEXT,
    "program_id" TEXT,
    "organization_role" "OrganizationRole",
    "program_role" "ProgramRole",
    "scoped_bloc_ids" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "created_by_id" TEXT NOT NULL,
    "expires_at" TIMESTAMP(3) NOT NULL,
    "max_uses" INTEGER,
    "use_count" INTEGER NOT NULL DEFAULT 0,
    "revoked_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "invitation_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "programs" (
    "id" TEXT NOT NULL,
    "slug" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "resume" TEXT NOT NULL DEFAULT '',
    "avant_propos" TEXT NOT NULL DEFAULT '',
    "organization_id" TEXT,
    "owner_id" TEXT NOT NULL,
    "visibility" "Visibility" NOT NULL DEFAULT 'prive',
    "published_at" TIMESTAMP(3),
    "published_version_id" TEXT,
    "preview_token_hash" TEXT,
    "preview_token_expires_at" TIMESTAMP(3),
    "forked_from_program_id" TEXT,
    "version_label" TEXT NOT NULL DEFAULT '0.1',
    "stars_count" INTEGER NOT NULL DEFAULT 0,
    "forks_count" INTEGER NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "vote_mode" "VoteMode" NOT NULL DEFAULT 'COUNT',
    "vote_threshold_count" INTEGER NOT NULL DEFAULT 10,
    "vote_threshold_percent" INTEGER NOT NULL DEFAULT 60,
    "vote_min_voters" INTEGER,
    "vote_duration_days" INTEGER,
    "propositions_policy" "PropositionsPolicy" NOT NULL DEFAULT 'membres_uniquement',
    "macro_budget" JSONB,
    "pinned_citizen_budget_id" TEXT,
    "methodology_version" TEXT NOT NULL DEFAULT 'v2',
    "legacy_costings" JSONB,
    "legacy_simulations" JSONB,
    "legacy_evaluations" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "programs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_members" (
    "program_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "ProgramRole" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "program_members_pkey" PRIMARY KEY ("program_id","user_id")
);

-- CreateTable
CREATE TABLE "bloc_referents" (
    "bloc_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "assigned_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "bloc_referents_pkey" PRIMARY KEY ("bloc_id","user_id")
);

-- CreateTable
CREATE TABLE "blocs" (
    "id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "intro" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "reuses" INTEGER NOT NULL DEFAULT 0,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "copied_from_bloc_id" TEXT,
    "copied_from_snapshot" JSONB,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "blocs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chapters" (
    "id" TEXT NOT NULL,
    "bloc_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "intro" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "reuses" INTEGER NOT NULL DEFAULT 0,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "copied_from_chapter_id" TEXT,
    "copied_from_snapshot" JSONB,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "chapters_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "intentions" (
    "id" TEXT NOT NULL,
    "chapter_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "sens" TEXT NOT NULL,
    "key_measure_id" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "reuses" INTEGER NOT NULL DEFAULT 0,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "copied_from_intention_id" TEXT,
    "copied_from_snapshot" JSONB,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "intentions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "measures" (
    "id" TEXT NOT NULL,
    "intention_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL DEFAULT '',
    "order" INTEGER NOT NULL DEFAULT 0,
    "status" "MeasureStatus" NOT NULL DEFAULT 'idee',
    "stars_count" INTEGER NOT NULL DEFAULT 0,
    "reuses" INTEGER NOT NULL DEFAULT 0,
    "revision" INTEGER NOT NULL DEFAULT 1,
    "copied_from_measure_id" TEXT,
    "copied_from_snapshot" JSONB,
    "budget_status" "BudgetStatus" NOT NULL DEFAULT 'non_chiffre',
    "budget_amount_eur" DECIMAL(18,0),
    "budget_min_eur" DECIMAL(18,0),
    "budget_max_eur" DECIMAL(18,0),
    "budget_display_unit" "BudgetUnit",
    "budget_kind" "BudgetKind",
    "budget_horizon" "BudgetHorizon",
    "budget_year_offset" INTEGER,
    "budget_note" TEXT,
    "co2_tonnes_per_year" DECIMAL(16,2),
    "co2_source_url" TEXT,
    "sols_ha" DECIMAL(12,2),
    "sols_source_url" TEXT,
    "eau_mm3_per_year" DECIMAL(12,4),
    "eau_source_url" TEXT,
    "legacy_costing" JSONB,
    "is_featured" BOOLEAN NOT NULL DEFAULT false,
    "featured_order" INTEGER,
    "smart_objective" JSONB,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "measures_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "measure_relations" (
    "id" TEXT NOT NULL,
    "source_measure_id" TEXT NOT NULL,
    "target_measure_id" TEXT NOT NULL,
    "type" "MeasureRelationType" NOT NULL,
    "note" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "measure_relations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "measure_eco_assessments" (
    "id" TEXT NOT NULL,
    "measure_id" TEXT NOT NULL,
    "axis" "BudgetVertAxis" NOT NULL,
    "state" "BudgetVertState" NOT NULL DEFAULT 'neutre',
    "justification" TEXT,
    "source_url" TEXT,
    "methodology_version" TEXT NOT NULL DEFAULT 'v2',
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "measure_eco_assessments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "premiers_jours_entries" (
    "id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "measure_id" TEXT,
    "phase" "PremiersJoursPhase" NOT NULL,
    "vehicule" TEXT NOT NULL,
    "legacy_label" TEXT,
    "order" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "premiers_jours_entries_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "program_versions" (
    "id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "version_number" INTEGER NOT NULL,
    "label" TEXT NOT NULL,
    "is_published" BOOLEAN NOT NULL DEFAULT false,
    "commit_message" TEXT,
    "snapshot" JSONB NOT NULL,
    "proposition_id" TEXT,
    "created_by_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "program_versions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "threads" (
    "id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "target_type" "ThreadTargetType",
    "target_id" TEXT,
    "scope" "ThreadScope" NOT NULL DEFAULT 'interne',
    "status" "ThreadStatus" NOT NULL DEFAULT 'ouvert',
    "pinned" BOOLEAN NOT NULL DEFAULT false,
    "resolved_by_id" TEXT,
    "resolved_at" TIMESTAMP(3),
    "converted_proposition_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "threads_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "comments" (
    "id" TEXT NOT NULL,
    "thread_id" TEXT NOT NULL,
    "author_id" TEXT NOT NULL,
    "parent_id" TEXT,
    "body" TEXT NOT NULL,
    "is_moderated" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "propositions" (
    "id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "number" INTEGER NOT NULL,
    "author_id" TEXT NOT NULL,
    "kind" "PropositionKind" NOT NULL,
    "target_type" "PropositionTargetType" NOT NULL,
    "target_id" TEXT NOT NULL,
    "target_label" TEXT NOT NULL,
    "base_revision" INTEGER,
    "title" TEXT NOT NULL,
    "rationale" TEXT,
    "payload" JSONB NOT NULL,
    "diff" JSONB NOT NULL,
    "state" "PropositionState" NOT NULL DEFAULT 'proposee',
    "refusal_reason" TEXT,
    "vote_closes_at" TIMESTAMP(3),
    "decided_by_id" TEXT,
    "decided_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "propositions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "proposition_votes" (
    "proposition_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "vote" "VoteValue" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "proposition_votes_pkey" PRIMARY KEY ("proposition_id","user_id")
);

-- CreateTable
CREATE TABLE "stars" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "target_type" "StarTargetType" NOT NULL,
    "target_id" TEXT NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "stars_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citizen_budgets" (
    "id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "owner_id" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "macro_budget" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "citizen_budgets_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "citizen_budget_members" (
    "citizen_budget_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "role" "CitizenBudgetRole" NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "citizen_budget_members_pkey" PRIMARY KEY ("citizen_budget_id","user_id")
);

-- CreateTable
CREATE TABLE "citizen_measure_overrides" (
    "id" TEXT NOT NULL,
    "citizen_budget_id" TEXT NOT NULL,
    "measure_id" TEXT NOT NULL,
    "budget_status" "BudgetStatus",
    "budget_amount_eur" DECIMAL(18,0),
    "budget_display_unit" "BudgetUnit",
    "budget_kind" "BudgetKind",
    "budget_horizon" "BudgetHorizon",
    "budget_year_offset" INTEGER,
    "eco_climat_attenuation" "BudgetVertState",
    "eco_climat_adaptation" "BudgetVertState",
    "eco_eau" "BudgetVertState",
    "eco_economie_circulaire" "BudgetVertState",
    "eco_pollutions" "BudgetVertState",
    "eco_biodiversite_sols" "BudgetVertState",
    "co2_tonnes_per_year" DECIMAL(16,2),
    "sols_ha" DECIMAL(12,2),
    "eau_mm3_per_year" DECIMAL(12,4),
    "legacy_override" JSONB,
    "note" TEXT,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "citizen_measure_overrides_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "attestations" (
    "id" TEXT NOT NULL,
    "program_id" TEXT NOT NULL,
    "program_version_id" TEXT NOT NULL,
    "auditor_id" TEXT NOT NULL,
    "target_type" "AttestationTargetType" NOT NULL,
    "target_id" TEXT NOT NULL,
    "aspect" "AttestationAspect" NOT NULL,
    "stance" "AttestationStance" NOT NULL,
    "methodology_version" TEXT NOT NULL,
    "rationale" TEXT NOT NULL,
    "sources" JSONB NOT NULL DEFAULT '[]',
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "attestations_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "notifications" (
    "id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "actor_id" TEXT,
    "program_id" TEXT,
    "type" "NotificationType" NOT NULL,
    "title" TEXT NOT NULL,
    "body" TEXT,
    "link_url" TEXT,
    "payload" JSONB,
    "read_at" TIMESTAMP(3),
    "emailed_at" TIMESTAMP(3),
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "notifications_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "users_email_key" ON "users"("email");

-- CreateIndex
CREATE INDEX "users_verified_badge_idx" ON "users"("verified", "badge");

-- CreateIndex
CREATE INDEX "oauth_accounts_user_id_idx" ON "oauth_accounts"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "oauth_accounts_provider_provider_account_id_key" ON "oauth_accounts"("provider", "provider_account_id");

-- CreateIndex
CREATE UNIQUE INDEX "verification_tokens_token_key" ON "verification_tokens"("token");

-- CreateIndex
CREATE INDEX "verification_tokens_expires_idx" ON "verification_tokens"("expires");

-- CreateIndex
CREATE UNIQUE INDEX "organizations_slug_key" ON "organizations"("slug");

-- CreateIndex
CREATE INDEX "organization_members_user_id_idx" ON "organization_members"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "invitation_links_code_key" ON "invitation_links"("code");

-- CreateIndex
CREATE INDEX "invitation_links_organization_id_idx" ON "invitation_links"("organization_id");

-- CreateIndex
CREATE INDEX "invitation_links_program_id_idx" ON "invitation_links"("program_id");

-- CreateIndex
CREATE INDEX "invitation_links_expires_at_idx" ON "invitation_links"("expires_at");

-- CreateIndex
CREATE UNIQUE INDEX "programs_slug_key" ON "programs"("slug");

-- CreateIndex
CREATE UNIQUE INDEX "programs_published_version_id_key" ON "programs"("published_version_id");

-- CreateIndex
CREATE UNIQUE INDEX "programs_preview_token_hash_key" ON "programs"("preview_token_hash");

-- CreateIndex
CREATE UNIQUE INDEX "programs_pinned_citizen_budget_id_key" ON "programs"("pinned_citizen_budget_id");

-- CreateIndex
CREATE INDEX "programs_organization_id_idx" ON "programs"("organization_id");

-- CreateIndex
CREATE INDEX "programs_owner_id_idx" ON "programs"("owner_id");

-- CreateIndex
CREATE INDEX "programs_visibility_published_at_idx" ON "programs"("visibility", "published_at");

-- CreateIndex
CREATE INDEX "programs_forked_from_program_id_idx" ON "programs"("forked_from_program_id");

-- CreateIndex
CREATE INDEX "program_members_user_id_idx" ON "program_members"("user_id");

-- CreateIndex
CREATE INDEX "program_members_program_id_role_idx" ON "program_members"("program_id", "role");

-- CreateIndex
CREATE INDEX "bloc_referents_user_id_idx" ON "bloc_referents"("user_id");

-- CreateIndex
CREATE INDEX "blocs_program_id_order_idx" ON "blocs"("program_id", "order");

-- CreateIndex
CREATE INDEX "blocs_copied_from_bloc_id_idx" ON "blocs"("copied_from_bloc_id");

-- CreateIndex
CREATE INDEX "chapters_bloc_id_order_idx" ON "chapters"("bloc_id", "order");

-- CreateIndex
CREATE INDEX "chapters_copied_from_chapter_id_idx" ON "chapters"("copied_from_chapter_id");

-- CreateIndex
CREATE UNIQUE INDEX "intentions_key_measure_id_key" ON "intentions"("key_measure_id");

-- CreateIndex
CREATE INDEX "intentions_chapter_id_order_idx" ON "intentions"("chapter_id", "order");

-- CreateIndex
CREATE INDEX "intentions_copied_from_intention_id_idx" ON "intentions"("copied_from_intention_id");

-- CreateIndex
CREATE INDEX "measures_intention_id_order_idx" ON "measures"("intention_id", "order");

-- CreateIndex
CREATE INDEX "measures_status_idx" ON "measures"("status");

-- CreateIndex
CREATE INDEX "measures_copied_from_measure_id_idx" ON "measures"("copied_from_measure_id");

-- CreateIndex
CREATE INDEX "measure_relations_target_measure_id_idx" ON "measure_relations"("target_measure_id");

-- CreateIndex
CREATE UNIQUE INDEX "measure_relations_source_measure_id_target_measure_id_type_key" ON "measure_relations"("source_measure_id", "target_measure_id", "type");

-- CreateIndex
CREATE INDEX "measure_eco_assessments_axis_state_idx" ON "measure_eco_assessments"("axis", "state");

-- CreateIndex
CREATE UNIQUE INDEX "measure_eco_assessments_measure_id_axis_key" ON "measure_eco_assessments"("measure_id", "axis");

-- CreateIndex
CREATE INDEX "premiers_jours_entries_program_id_phase_order_idx" ON "premiers_jours_entries"("program_id", "phase", "order");

-- CreateIndex
CREATE INDEX "premiers_jours_entries_measure_id_idx" ON "premiers_jours_entries"("measure_id");

-- CreateIndex
CREATE UNIQUE INDEX "program_versions_proposition_id_key" ON "program_versions"("proposition_id");

-- CreateIndex
CREATE INDEX "program_versions_program_id_created_at_idx" ON "program_versions"("program_id", "created_at");

-- CreateIndex
CREATE INDEX "program_versions_program_id_is_published_idx" ON "program_versions"("program_id", "is_published");

-- CreateIndex
CREATE UNIQUE INDEX "program_versions_program_id_version_number_key" ON "program_versions"("program_id", "version_number");

-- CreateIndex
CREATE UNIQUE INDEX "program_versions_program_id_label_key" ON "program_versions"("program_id", "label");

-- CreateIndex
CREATE UNIQUE INDEX "threads_converted_proposition_id_key" ON "threads"("converted_proposition_id");

-- CreateIndex
CREATE INDEX "threads_program_id_scope_status_pinned_created_at_idx" ON "threads"("program_id", "scope", "status", "pinned", "created_at");

-- CreateIndex
CREATE INDEX "threads_program_id_target_type_target_id_idx" ON "threads"("program_id", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "threads_author_id_idx" ON "threads"("author_id");

-- CreateIndex
CREATE INDEX "comments_thread_id_created_at_idx" ON "comments"("thread_id", "created_at");

-- CreateIndex
CREATE INDEX "comments_parent_id_idx" ON "comments"("parent_id");

-- CreateIndex
CREATE INDEX "comments_author_id_idx" ON "comments"("author_id");

-- CreateIndex
CREATE INDEX "propositions_program_id_state_created_at_idx" ON "propositions"("program_id", "state", "created_at");

-- CreateIndex
CREATE INDEX "propositions_program_id_target_type_target_id_idx" ON "propositions"("program_id", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "propositions_author_id_idx" ON "propositions"("author_id");

-- CreateIndex
CREATE INDEX "propositions_state_vote_closes_at_idx" ON "propositions"("state", "vote_closes_at");

-- CreateIndex
CREATE UNIQUE INDEX "propositions_program_id_number_key" ON "propositions"("program_id", "number");

-- CreateIndex
CREATE INDEX "proposition_votes_user_id_idx" ON "proposition_votes"("user_id");

-- CreateIndex
CREATE INDEX "stars_target_type_target_id_idx" ON "stars"("target_type", "target_id");

-- CreateIndex
CREATE UNIQUE INDEX "stars_user_id_target_type_target_id_key" ON "stars"("user_id", "target_type", "target_id");

-- CreateIndex
CREATE INDEX "citizen_budgets_program_id_created_at_idx" ON "citizen_budgets"("program_id", "created_at");

-- CreateIndex
CREATE INDEX "citizen_budgets_owner_id_idx" ON "citizen_budgets"("owner_id");

-- CreateIndex
CREATE INDEX "citizen_budget_members_user_id_idx" ON "citizen_budget_members"("user_id");

-- CreateIndex
CREATE INDEX "citizen_measure_overrides_measure_id_idx" ON "citizen_measure_overrides"("measure_id");

-- CreateIndex
CREATE UNIQUE INDEX "citizen_measure_overrides_citizen_budget_id_measure_id_key" ON "citizen_measure_overrides"("citizen_budget_id", "measure_id");

-- CreateIndex
CREATE INDEX "attestations_program_id_program_version_id_idx" ON "attestations"("program_id", "program_version_id");

-- CreateIndex
CREATE INDEX "attestations_target_type_target_id_aspect_idx" ON "attestations"("target_type", "target_id", "aspect");

-- CreateIndex
CREATE INDEX "attestations_auditor_id_idx" ON "attestations"("auditor_id");

-- CreateIndex
CREATE UNIQUE INDEX "attestations_auditor_id_program_version_id_target_type_targ_key" ON "attestations"("auditor_id", "program_version_id", "target_type", "target_id", "aspect");

-- CreateIndex
CREATE INDEX "notifications_user_id_read_at_created_at_idx" ON "notifications"("user_id", "read_at", "created_at");

-- CreateIndex
CREATE INDEX "notifications_program_id_idx" ON "notifications"("program_id");

-- AddForeignKey
ALTER TABLE "oauth_accounts" ADD CONSTRAINT "oauth_accounts_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "organization_members" ADD CONSTRAINT "organization_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation_links" ADD CONSTRAINT "invitation_links_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation_links" ADD CONSTRAINT "invitation_links_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "invitation_links" ADD CONSTRAINT "invitation_links_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_organization_id_fkey" FOREIGN KEY ("organization_id") REFERENCES "organizations"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_published_version_id_fkey" FOREIGN KEY ("published_version_id") REFERENCES "program_versions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_forked_from_program_id_fkey" FOREIGN KEY ("forked_from_program_id") REFERENCES "programs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "programs" ADD CONSTRAINT "programs_pinned_citizen_budget_id_fkey" FOREIGN KEY ("pinned_citizen_budget_id") REFERENCES "citizen_budgets"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_members" ADD CONSTRAINT "program_members_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_members" ADD CONSTRAINT "program_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloc_referents" ADD CONSTRAINT "bloc_referents_bloc_id_fkey" FOREIGN KEY ("bloc_id") REFERENCES "blocs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "bloc_referents" ADD CONSTRAINT "bloc_referents_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocs" ADD CONSTRAINT "blocs_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "blocs" ADD CONSTRAINT "blocs_copied_from_bloc_id_fkey" FOREIGN KEY ("copied_from_bloc_id") REFERENCES "blocs"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_bloc_id_fkey" FOREIGN KEY ("bloc_id") REFERENCES "blocs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "chapters" ADD CONSTRAINT "chapters_copied_from_chapter_id_fkey" FOREIGN KEY ("copied_from_chapter_id") REFERENCES "chapters"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intentions" ADD CONSTRAINT "intentions_chapter_id_fkey" FOREIGN KEY ("chapter_id") REFERENCES "chapters"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intentions" ADD CONSTRAINT "intentions_key_measure_id_fkey" FOREIGN KEY ("key_measure_id") REFERENCES "measures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "intentions" ADD CONSTRAINT "intentions_copied_from_intention_id_fkey" FOREIGN KEY ("copied_from_intention_id") REFERENCES "intentions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measures" ADD CONSTRAINT "measures_intention_id_fkey" FOREIGN KEY ("intention_id") REFERENCES "intentions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measures" ADD CONSTRAINT "measures_copied_from_measure_id_fkey" FOREIGN KEY ("copied_from_measure_id") REFERENCES "measures"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measure_relations" ADD CONSTRAINT "measure_relations_source_measure_id_fkey" FOREIGN KEY ("source_measure_id") REFERENCES "measures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measure_relations" ADD CONSTRAINT "measure_relations_target_measure_id_fkey" FOREIGN KEY ("target_measure_id") REFERENCES "measures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "measure_eco_assessments" ADD CONSTRAINT "measure_eco_assessments_measure_id_fkey" FOREIGN KEY ("measure_id") REFERENCES "measures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "premiers_jours_entries" ADD CONSTRAINT "premiers_jours_entries_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "premiers_jours_entries" ADD CONSTRAINT "premiers_jours_entries_measure_id_fkey" FOREIGN KEY ("measure_id") REFERENCES "measures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_versions" ADD CONSTRAINT "program_versions_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_versions" ADD CONSTRAINT "program_versions_proposition_id_fkey" FOREIGN KEY ("proposition_id") REFERENCES "propositions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "program_versions" ADD CONSTRAINT "program_versions_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "threads" ADD CONSTRAINT "threads_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "threads" ADD CONSTRAINT "threads_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "threads" ADD CONSTRAINT "threads_resolved_by_id_fkey" FOREIGN KEY ("resolved_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "threads" ADD CONSTRAINT "threads_converted_proposition_id_fkey" FOREIGN KEY ("converted_proposition_id") REFERENCES "propositions"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_thread_id_fkey" FOREIGN KEY ("thread_id") REFERENCES "threads"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "comments" ADD CONSTRAINT "comments_parent_id_fkey" FOREIGN KEY ("parent_id") REFERENCES "comments"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propositions" ADD CONSTRAINT "propositions_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propositions" ADD CONSTRAINT "propositions_author_id_fkey" FOREIGN KEY ("author_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "propositions" ADD CONSTRAINT "propositions_decided_by_id_fkey" FOREIGN KEY ("decided_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposition_votes" ADD CONSTRAINT "proposition_votes_proposition_id_fkey" FOREIGN KEY ("proposition_id") REFERENCES "propositions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "proposition_votes" ADD CONSTRAINT "proposition_votes_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "stars" ADD CONSTRAINT "stars_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_budgets" ADD CONSTRAINT "citizen_budgets_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_budgets" ADD CONSTRAINT "citizen_budgets_owner_id_fkey" FOREIGN KEY ("owner_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_budget_members" ADD CONSTRAINT "citizen_budget_members_citizen_budget_id_fkey" FOREIGN KEY ("citizen_budget_id") REFERENCES "citizen_budgets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_budget_members" ADD CONSTRAINT "citizen_budget_members_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_measure_overrides" ADD CONSTRAINT "citizen_measure_overrides_citizen_budget_id_fkey" FOREIGN KEY ("citizen_budget_id") REFERENCES "citizen_budgets"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "citizen_measure_overrides" ADD CONSTRAINT "citizen_measure_overrides_measure_id_fkey" FOREIGN KEY ("measure_id") REFERENCES "measures"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attestations" ADD CONSTRAINT "attestations_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attestations" ADD CONSTRAINT "attestations_program_version_id_fkey" FOREIGN KEY ("program_version_id") REFERENCES "program_versions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "attestations" ADD CONSTRAINT "attestations_auditor_id_fkey" FOREIGN KEY ("auditor_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_actor_id_fkey" FOREIGN KEY ("actor_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "notifications" ADD CONSTRAINT "notifications_program_id_fkey" FOREIGN KEY ("program_id") REFERENCES "programs"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Contraintes CHECK métier (PostgreSQL 18)
ALTER TABLE "measure_relations"
  ADD CONSTRAINT "chk_measure_relation_no_self_loop" CHECK ("source_measure_id" <> "target_measure_id");

ALTER TABLE "programs"
  ADD CONSTRAINT "chk_vote_threshold_percent" CHECK ("vote_threshold_percent" BETWEEN 1 AND 100),
  ADD CONSTRAINT "chk_vote_threshold_count" CHECK ("vote_threshold_count" >= 1);

ALTER TABLE "measures"
  ADD CONSTRAINT "chk_measure_budget_non_negative" CHECK ("budget_amount_eur" IS NULL OR "budget_amount_eur" >= 0),
  ADD CONSTRAINT "chk_measure_budget_year_offset" CHECK ("budget_year_offset" IS NULL OR "budget_year_offset" BETWEEN 1 AND 5);

ALTER TABLE "invitation_links"
  ADD CONSTRAINT "chk_invitation_scope_target" CHECK (
    ("scope" = 'organization' AND "organization_id" IS NOT NULL AND "organization_role" IS NOT NULL AND "program_id" IS NULL)
    OR
    ("scope" = 'program' AND "program_id" IS NOT NULL AND "program_role" IS NOT NULL AND "organization_id" IS NULL)
  );

ALTER TABLE "threads"
  ADD CONSTRAINT "chk_thread_target_pair" CHECK (
    ("target_type" IS NULL AND "target_id" IS NULL) OR ("target_type" IS NOT NULL AND "target_id" IS NOT NULL)
  );
