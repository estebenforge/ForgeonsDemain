# Roadmap — Forgeons Demain

> Dernière mise à jour : **18/12/2026** — Alignée sur la cible **MVP « Premier Parti Pilote »** et l'audit sécurité/stack.

---

## État actuel (en ligne, pré-lancement protégé)

- Déployé sur le VPS Hostinger via Coolify : `https://forgeonsdemain.inter-sign.com` (protégé par **HTTP Basic Auth Traefik** le temps de la mise à niveau sécurité/MVP, limites `0.5 vCPU` / `384 MiB` / `0 swap`).
- Stack en production : **Next.js `16.5.3` (Turbopack)** / **React `19.3.1`** / **PostgreSQL 18 (`db_politique`) + Prisma 7** derrière `DataStore`, avec organisations & commissions, forum 2 niveaux, votes à seuil, **Double Chiffrage v2** (Budget normalisé + Budget Vert 6 axes / 9 limites planétaires), exports, permaliens et attestations v1.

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

### Étape 3 — Double chiffrage crédible (Budget normalisé + Budget Vert) ✅
- [x] **Budget structuré (`methodologie/v2/budget.json` + `src/lib/chiffrage/v2/`)** : unités normalisées en euros canoniques (`€`/`k€`/`M€`/`Md€`), nature (`depense`/`recette`/`redeploiement`), horizon (`annuel`/`mandat`/`ponctuel`), fourchette min–max, couverture explicite des mesures `non_chiffre` vs `sans_impact_budgetaire`, liens entre mesures (`financee_par`, `depend_de`, `en_tension_avec`).
- [x] **Écologie en 2 étages (`methodologie/v2/ecologie.json`)** :
  - Grille **Budget Vert de l'État** (6 axes mappés aux 9 limites planétaires, 5 états non compensables) croisée en **€** et en **nombre de mesures** sur `/programme/[slug]/empreinte` (fonctionne sur tous les programmes).
  - Suppression définitive de `ecoScore` et `EcoRating` (`+++/---`), quantification physique optionnelle sourcée (CO₂, sols, eau) avec taux de couverture, et simulations citoyennes v2 avec diff Budget Vert axe par axe.

### Étape 4 — Publication, Vues de campagne & Ouverture publique ✅ (prêt pour go-live)
- [x] **Versioning complet** : séparation stricte brouillon éditeur vs dernière révision publiée (`publishedVersionId` + `?draft=1`), lien de prévisualisation privée sous embargo (`?preview=<token>`, hash SHA-256 + expiration), sélecteur diff A ↔ B (`/versions?from=...&to=...`), normalisation version (fin du bug `"vv0.7"`).
- [x] **Vues dérivées & Exports** : « Premiers jours » éditable par référence `measureId` avec calcul Double Chiffrage v2 en direct (fin du cumul codé en dur), étoiles & forks complets persistants, export **PDF imprimable** (`/imprimer` + `@media print`) + **Markdown / JSON** (`/api/programme/[slug]/export`), permaliens par mesure (`/mesure/[measureId]`) + OpenGraph.
- [x] **Attestations d'auditeurs v1** (`/attestations` + fiches mesures), pages de résilience (`error.tsx`, `not-found.tsx`, `loading.tsx`).
- [x] **Montée majeure Next.js 16** : `next@16.5.3` (Turbopack), `react@19.3.1`, `eslint-config-next@16.5.3` (flat config natif sans `@eslint/eslintrc`).
- [ ] **Ouverture publique (au feu vert)** : retrait de la HTTP Basic Auth pré-lancement sur Traefik.

---

## V2 (après le premier parti pilote)
- Comparateur multi-programmes côte à côte.
- Miroir Git public de transparence automatisé (cron).
- Serveur MCP + rédaction assistée par IA (avec garde-fou : l'IA rédige, le moteur chiffre, l'humain valide).
- Tests E2E Playwright & migration éventuelle Auth.js → Better Auth.
