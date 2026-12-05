# Roadmap — Forgeons Demain

> Dernière mise à jour : **05/12/2026** — Alignée sur la cible **MVP « Premier Parti Pilote »** et l'audit sécurité/stack.

---

## État actuel (en ligne, pré-lancement protégé)

- Déployé sur le VPS Hostinger via Coolify : `https://forgeonsdemain.inter-sign.com` (protégé par **HTTP Basic Auth Traefik** le temps de la mise à niveau sécurité/MVP, limites `0.5 vCPU` / `384 MiB` / `0 swap`).
- Prototype fonctionnel en Next.js `15.5.29` / React `19.0.9` / SQLite (`@libsql/client`), avec éditeur arborescent, propositions basiques, simulations citoyennes et historique partiel.

---

## Cap MVP — « Premier Parti Pilote »

Permettre à un premier parti ou collectif (15–60 personnes en commissions) de concevoir, débattre, chiffrer et publier son programme collaborativement.

### Étape 1 — Fondations Prisma + PostgreSQL 18 + Sécurité prod
- [ ] **Schéma Prisma normalisé** sur PostgreSQL 18 (`infra-postgres` / `db_politique`) derrière `DataStore` (`Organization`, `Program`, `Bloc`, `Chapter`, `Intention`, `Measure`, `MeasureEcoAssessment`, `ProgramVersion`, `Thread`, `Comment`, `Proposition`, `PropositionVote`, `Star`, `Attestation`, `InvitationLink`).
- [ ] **Sécurité Phase 0** :
  - Désactiver l'auth `"dev"` en prod ; brancher **Magic Link email (MailerSend)** + **OAuth Google / GitHub** + invitations par lien.
  - Appliquer strictement `visibility: "prive"` (zéro fuite sur `/decouvrir`, `/programme/*`, forks ou cache statique).
  - Corriger les IDOR et escalades de rôles (`castVoteAction`, `canAssignRole`, `setPinnedCitizenBudgetAction`, `saveProgramAction`, suppression de `listUsers()` côté client).
  - Ajouter validation runtime **Zod**, validation URL `http(s):`, en-têtes HTTP de sécurité (`next.config.ts`), `output: "standalone"` et `/api/health`.
- [ ] **Qualité & CI** : ESLint (flat config), Vitest (moteur chiffrage, diff, permissions), GitHub Actions, mises à jour mineures (`react@19.3`, `postcss@8.5.34`, `typescript@5.8`).

### Étape 2 — Collaboration de parti : Forum, Commissions & Vote à seuil
- [ ] **Espace Organisation & commissions** : programmes rattachés à une Organisation, référents scopés par Bloc, statuts éditoriaux des mesures (`idee` → `redaction` → `a_chiffrer` → `relecture` → `validee`) + tableau de bord d'avancement.
- [ ] **Débats / Forum à 2 niveaux** : discussions contextuelles sur chaque nœud (interne privé vs public) + Forum général du programme avec conversion en 1 clic vers une Proposition.
- [ ] **Propositions fiables & vote à seuil** : diff calculé côté serveur, règles d'adoption configurables par programme (seuil en nombre de « Pour » ou en `%`, minimum de votants optionnel), adoption créant automatiquement une révision append-only.
- [ ] **Notifications** in-app + emails (MailerSend).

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
