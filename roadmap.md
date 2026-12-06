# Roadmap — Forgeons Demain

> Dernière mise à jour : **05/12/2026** — Alignée sur la cible **MVP « Premier Parti Pilote »** et l'audit sécurité/stack.

---

## État actuel (en ligne, pré-lancement protégé)

- Déployé sur le VPS Hostinger via Coolify : `https://forgeonsdemain.inter-sign.com` (protégé par **HTTP Basic Auth Traefik** le temps de la mise à niveau sécurité/MVP, limites `0.5 vCPU` / `384 MiB` / `0 swap`).
- Prototype fonctionnel en Next.js `15.5.29` / React `19.0.9` / SQLite (`@libsql/client`), avec éditeur arborescent, propositions basiques, simulations citoyennes et historique partiel.

---

## Cap MVP — « Premier Parti Pilote »

Permettre à un premier parti ou collectif (15–60 personnes en commissions) de concevoir, débattre, chiffrer et publier son programme collaborativement.

### Étape 1 — Fondations Prisma + PostgreSQL 18 + Sécurité prod ✅
- [x] **Schéma Prisma normalisé** sur PostgreSQL 18 (`infra-postgres` / `db_politique`) derrière `DataStore` (`Organization`, `Program`, `Bloc`, `Chapter`, `Intention`, `Measure`, `MeasureEcoAssessment`, `ProgramVersion`, `Thread`, `Comment`, `Proposition`, `PropositionVote`, `Star`, `Attestation`, `InvitationLink`).
- [x] **Sécurité Phase 0** :
  - Auth `"dev"` désactivée en prod ; abstraction `src/lib/mail/` MailerSend prête + OAuth Google / GitHub vérifié (`email_verified` + `upsertOAuthUser`).
  - Isolation stricte `visibility: "prive"` (zéro fuite sur `/decouvrir`, `/programme/*`, forks ou cache statique).
  - Correctifs IDOR / escalades de rôles (`castVoteAction`, `canAssignRole`, `setPinnedCitizenBudgetAction`, `saveProgramAction`, suppression de `listUsers()` côté client).
  - Validation runtime **Zod**, validation URL `http(s):`, en-têtes HTTP de sécurité (`next.config.ts`), `output: "standalone"` et `/api/health`.
- [x] **Qualité & CI** : ESLint (flat config), Vitest, GitHub Actions CI.

### Étape 2 — Collaboration de parti : Forum, Commissions & Vote à seuil ✅
- [x] **Espace Organisation & commissions** : `/organisations` + `/organisations/[slug]`, rôle `referent` scopé par Bloc (`requireBlocEditor`), statuts éditoriaux des mesures (`idee` → `redaction` → `a_chiffrer` → `relecture` → `validee`) + barre d'avancement éditeur, liens d'invitation `/rejoindre/[code]`.
- [x] **Débats / Forum à 2 niveaux** : `/programme/[slug]/debats` + `/debats/[threadId]` (Atelier interne privé vs Débats publics, fils contextuels par Bloc/Mesure, modération, conversion en 1 clic vers une Proposition).
- [x] **Propositions fiables & vote à seuil** : diff calculé côté serveur (`computePropositionDiff`), règles d'adoption configurables (`COUNT` / `PERCENT`, quorum, durée, `propositionsPolicy`), adoption créant automatiquement une révision append-only.
- [x] **Notifications** in-app (`/notifications`) ; emails MailerSend prêts à brancher dès ajout des clés env.

### Étape 3 — Double chiffrage crédible (Budget normalisé + Budget Vert)
- [ ] **Budget structuré** : unités normalisées (correction du bug `k€`/`M€`/`Md€`), nature (`dépense`/`recette`/`redéploiement`), horizon, fourchette, couverture explicite des mesures non chiffrées, liens entre mesures (`financée par`, `dépend de`).
- [ ] **Écologie en 2 étages (`methodologie/v2/`)** :
  - Grille **Budget Vert de l'État** (6 axes mappés aux 9 limites planétaires, 5 états non compensables) croisée en **€** et en **nombre de mesures** sur la page Empreinte.
  - Suppression définitive du score agrégé `ecoScore` et ajout de la quantification physique optionnelle sourcée (CO₂, sols, eau).

### Étape 4 — Publication, Vues de campagne & Ouverture publique
- [ ] **Versioning complet** : séparation stricte brouillon éditeur vs dernière révision publiée, lien de prévisualisation privée (embargo), sélecteur diff A ↔ B, correction du bug `"vv0.7"` / `nextVersion()`.
- [ ] **Vues dérivées & Exports** : « Premiers jours » éditable par référence `measureId` (fin du cumul codé en dur), étoiles & forks complets persistants, export **PDF imprimable** + **Markdown / JSON**, permaliens par mesure + OpenGraph.
- [ ] **Attestations d'auditeurs v1**, pages de résilience (`error.tsx`, `not-found.tsx`, `loading.tsx`), montée **Next.js 16**, retrait de la Basic Auth pré-lancement.

---

## V2 (après le premier parti pilote)
- Comparateur multi-programmes côte à côte.
- Miroir Git public de transparence automatisé (cron).
- Serveur MCP + rédaction assistée par IA (avec garde-fou : l'IA rédige, le moteur chiffre, l'humain valide).
- Tests E2E Playwright & migration éventuelle Auth.js → Better Auth.
