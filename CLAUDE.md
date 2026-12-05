# CLAUDE.md — Forgeons Demain

Contexte technique et règles persistantes pour les agents IA.
- **Vision & spécification produit complète** : [concept-plateforme-programmes.md](concept-plateforme-programmes.md)
- **Feuille de route & état actuel** : [roadmap.md](roadmap.md)
- **Référentiels de chiffrage** : [methodologie/README.md](methodologie/README.md)

---

## Ce qu'est Forgeons Demain

Plateforme open source, « le GitHub des programmes politiques », à l'échelle nationale française.
Des organisations/partis, candidats et collectifs construisent, débattent, chiffrent et partagent leur programme de façon modulaire et collaborative (atelier privé → publication versionnée, débats/forum, propositions votées à seuil, étoiles, fork, double chiffrage **€ + écologie**).

---

## Principes non négociables (à ne jamais violer dans le code)

1. **Pas de fusion silencieuse automatique.** Une proposition passe par `proposée → en débat / en vote → seuil atteint → adoptée / refusée` (retirable par l'auteur tant qu'elle est active). Les règles de vote sont paramétrables par programme (seuil en nombre de « Pour » ou en `%`, minimum de votants optionnel). L'adoption est un acte humain explicite qui crée une **nouvelle révision** (historique **append-only**, jamais d'écrasement).
2. **Brouillon privé vs révision publiée.** Un programme privé (`visibility: "prive"`) n'est jamais exposé sur `/decouvrir` ni accessible aux non-membres. Une fois publié à partir d'une révision choisie, les éditions ultérieures restent en brouillon jusqu'au commit/publication suivant. Le retour privé → public est quasi-irréversible.
3. **Double chiffrage jamais fusionné en un score unique.** € d'un côté, écologie de l'autre — **interdiction absolue** de calculer un score écologique agrégé unique (type `ecoScore` additif).
4. **Écologie en 2 étages, sans compensation entre axes :**
   - **Étage 1 (systématique, objectif)** : grille **Budget Vert de l'État (6 axes mappés aux 9 limites planétaires)** avec 5 états non compensables (`favorable`, `mixte`, `neutre`, `defavorable`, `non-evalue`), agrégée par axe en **€** et en **nombre de mesures** (les montants défavorables ne sont jamais soustraits des favorables).
   - **Étage 2 (optionnel, sourcé)** : quantification physique quand des données fiables existent (`CO₂` en Mt/an, `Sols` en ha, `Eau` en Mm³/an), toujours avec unités normalisées.
5. **Chiffrage transparent et déterministe.** Chaque chiffre ou qualification pointe vers sa source et une version figée de `methodologie/vN/`. Les mesures non encore chiffrées/évaluées sont affichées explicitement comme telles (jamais comptées silencieusement à `0 €`). Le propriétaire fait foi sur le chiffrage officiel ; les contre-chiffrages communautaires restent visibles à côté.
6. **Deux signaux de qualité séparés** : étoiles = popularité/découverte (jamais validation des chiffres) ; attestations d'auditeurs vérifiés = crédibilité (épinglées à une révision + version de méthodo).
7. **IA (plus tard, V2/MCP) : rédige du contenu, ne chiffre jamais.** Tout contenu IA est marqué et validé humainement.
8. **Portabilité stricte : zéro code spécifique à un hébergeur.** Next.js standard + `process.env` + Dockerfile portable. Interdits : `@vercel/*`, bindings propriétaires Cloudflare/Vercel dans la logique métier. Tout accès externe (DB, mail, stockage) passe par une abstraction interne (`src/lib/db/`, etc.).
9. **Sécurité par défaut en production.** Jamais d'auth `dev` sans mot de passe en prod ; validation runtime (`zod`) obligatoire sur toutes les Server Actions et routes API ; contrôle d'autorisation serveur systématique (jamais faire confiance à un `programId`/`slug` fourni par le client).

---

## Stack technique

- **Framework** : Next.js `15.5.x` (App Router, React 19, TypeScript `strict`, cible montée Next.js `16.5.x`).
- **Base de données** :
  - **Cible production (VPS)** : **PostgreSQL 18** (`infra-postgres:5432`, base `db_politique`) via **Prisma** (`@prisma/adapter-pg`), encapsulé derrière l'interface `DataStore` (`src/lib/db/`). Schéma relationnel normalisé (fin du blob JSON unique `programs.blocs`).
  - **Actuel (prototype déployé)** : SQLite `@libsql/client` (`/app/.data/forgeons.db`) en cours de migration vers Prisma + Postgres 18.
- **Auth** : Auth.js v5 (`next-auth`) + fournisseurs **Email Magic Link (MailerSend SMTP/API)**, **Google**, **GitHub** (évolution ultérieure possible vers Better Auth sur Prisma/Postgres).
- **Moteur de chiffrage** : librairie TypeScript pure et déterministe (`src/lib/chiffrage/`), testée sous Vitest, contre `methodologie/vN/`.
- **Hébergement actuel** : **VPS Hostinger + Coolify** (`https://forgeonsdemain.inter-sign.com`), conteneur Docker `node:22-slim` (cible `output: "standalone"`), limites `0.5 vCPU` / `384 MiB` / `0 swap`. Protection HTTP Basic Auth Traefik active en pré-lancement.

---

## Hiérarchie & entités clés

```
Organisation (Parti / Collectif / Candidat)
└── Programme (règles de vote, visibilité, révision publiée, forked_from)
    ├── Avant-propos
    ├── Bloc (référents optionnels) → Chapitre → Intention (sens + mesure clé ★) → Mesure
    │                                                                               ├── Chiffrage € structuré + liens entre mesures
    │                                                                               ├── Qualification Budget Vert (6 axes) + physique optionnel
    │                                                                               └── Sources (http/https validées)
    ├── Vues dérivées (référencent measureId, zéro duplication) : Top mesures, Premiers jours
    ├── Débats / Forum (fils généraux + fils contextuels par Bloc/Chapitre/Intention/Mesure)
    ├── Propositions (diff calculé serveur, vote à seuil paramétrable, adoption → ProgramVersion)
    ├── Simulations citoyennes & Attestations d'auditeurs
    └── Étoiles (programme ou mesure)
```

---

## Commandes

```bash
npm run dev          # serveur de développement local
npm run build        # build production standard Next.js
npm run start        # démarrage production
npm run typecheck    # tsc --noEmit
npm run lint         # ESLint (flat config)
npm run test         # Vitest (moteur chiffrage, diff, permissions)
```

---

## Conventions

- UI et textes métier en **français**. TypeScript `strict: true`.
- Validation runtime (`zod`) sur toutes les Server Actions et API routes.
- Toute mutation de données passe par `getStore()` (`src/lib/db/`) — aucun appel Prisma/SQL direct dans les composants ou pages.
- Pages publiques : cache contrôlé (jamais de `force-static` exposant des données privées ou figeant un seed mémoire au build Docker).
