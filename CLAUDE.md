# CLAUDE.md — Forgeons Demain

Contexte projet persistant pour Claude Code. Lire aussi `concept-plateforme-programmes.md` (spec produit complète).

## Ce qu'est Forgeons Demain

Plateforme open source, « le GitHub des programmes politiques », à l'échelle nationale française.
Des candidats et partis construisent, chiffrent et partagent leur programme **en public**, de façon
modulaire et collaborative (philosophie de forge : propositions, rôles, étoiles, fork, visibilité
privé→public). Signature du produit : le **double chiffrage** — budget en euros ET impact écologique.

## Principes non négociables (à ne jamais violer dans le code)

- **Pas de fusion automatique.** Le propriétaire accepte/refuse chaque proposition à la main.
  Machine à états d'une proposition : `proposée → en revue → acceptée / refusée` (retirable par l'auteur).
  `acceptée` crée une **nouvelle révision** (historique **append-only**, jamais d'écrasement).
- **Double chiffrage jamais fusionné en un score unique.** € d'un côté, écologie de l'autre.
- **Écologie = multi-capitaux NON substituables** : CO₂ (t eq), sols artificialisés (m²),
  biodiversité, eau. Affichés séparément, **jamais compensés** entre eux.
- **Chiffrage par mesure = indicatif seulement.** L'équilibre réel se calcule sur les pages
  **Budget** et **Empreinte écologique** (chiffrage d'ensemble), pas en additionnant des mesures.
- **Le propriétaire fait foi** sur les chiffres ; les simulations alternatives de la communauté
  restent visibles à côté, votables.
- **Moteur de chiffrage déterministe et auditable** : calculé côté client contre une **version de
  méthodologie versionnée**. Jamais un chiffre inventé.
- **Deux signaux de qualité séparés** : étoiles = popularité/découverte (jamais validation des
  chiffres) ; attestations d'auditeurs vérifiés = crédibilité.
- **Visibilité privé → public quasi-irréversible** ; on publie à partir d'une révision choisie.
- **IA (plus tard, V6/MCP) : rédige du contenu, ne chiffre jamais.** Tout contenu IA est marqué et
  validé par le propriétaire.
- **RÈGLE : aucun code spécifique à un hébergeur.** On déploie sur Vercel pour l'instant, mais on
  n'écrit **jamais** de code qui en dépend. Interdits : les primitives propriétaires (`@vercel/*`,
  Vercel KV/Postgres/Blob, helpers spécifiques Vercel) dans la logique métier. On reste sur du
  **Next.js standard et portable**, pour pouvoir basculer d'hébergeur (Cloudflare ou autre) sans
  rien réécrire. Tout accès à une ressource externe (base, stockage, cron) passe par une **couche
  d'abstraction** interne, pas par une API liée au fournisseur.

## Stack technique

- **Framework** : Next.js (App Router, React, TypeScript strict).
- **Déploiement (phase prototype)** : **Vercel** (natif Next.js, `git push` → URL de preview par PR).
  But de cette phase : tester et partager avec une petite communauté, sans surcoût d'infra.
  ⚠️ **La cible de production reste à décider plus tard** (Cloudflare/OpenNext envisagé pour la
  résilience et le coût à l'échelle). Ne PAS installer OpenNext / Wrangler à ce stade.
  Pages publiques en **génération statique** (ISR/SSG) dès maintenant : bon pour le coût *et* portable.
- **Base (source de vérité)** : **Neon (Postgres)** par défaut — ou **Cloudflare D1 (SQLite)** en
  alternative tout-Cloudflare. Garder la couche d'accès aux données **abstraite** (choix réversible).
- **Auth** : **Auth.js** (fournisseurs GitHub/Google), pose les badges de vérification.
- **Moteur de chiffrage** : librairie TypeScript côté client, déterministe, contre `methodologie/vN/`.
- **Miroir Git de transparence** : Worker cron exportant les programmes publics vers un dépôt Git public.

Architecture : **la base est la source de vérité, Git n'est qu'un miroir de transparence** (export).
Les lectures publiques sont statiques/cachées ; seules les écritures rares touchent la base.

## Hiérarchie d'un programme

```
Programme
├── Avant-propos
├── Bloc → Chapitre → Intention → Mesure
│                     (Intention porte « le sens » = le pourquoi)
│                     (une Mesure clé ★ par intention)
```
Vues dérivées (référencent les mesures, ne les dupliquent pas) : « Top X des mesures »,
« Premiers jours de mandat ».

## Modèle de données (entités)

`USER` (badge), `PROGRAM` (owner, visibility, forked_from), `BLOC` → `CHAPTER` → `INTENTION`
(key_measure) → `MEASURE` (copied_from = provenance snapshot), `COSTING` (kind budget|éco,
is_official, methodology_version), `METHODOLOGY` (version), `PROPOSITION` (state), `ATTESTATION`
(auditor, costing, stance), `STAR` (cible = programme ou mesure), `MEMBERSHIP` (role :
propriétaire / collaborateur / contributeur / auditeur).

## MVP — par où commencer

**L'éditeur de programme** (blocs → mesures + double chiffrage indicatif + mesure clé ★).
Ordre suggéré : (1) layout + arborescence avec données factices, sans backend ; (2) brancher la
base ; (3) le double chiffrage indicatif ; (4) l'aperçu public. Construire **écran par écran** à
partir des wireframes dans `design/`.

## Conventions

- UI en **français**. TypeScript strict.
- **Portabilité d'abord** (voir la règle dans les principes) : Next.js standard, zéro API propriétaire.
- Couche d'accès données abstraite (`src/lib/db/`) : l'app parle à une interface, pas directement à
  un fournisseur — pour rester réversible (Neon, D1, autre).
- Pareil pour stockage/cron/mail : passer par une petite abstraction interne, jamais un SDK d'hébergeur.
- Pages publiques en **SSG/ISR** (statique) : bon pour le coût, la vitesse, et la portabilité.
- Variables d'environnement standard (`process.env`), pas de bindings spécifiques à une plateforme
  dans le code métier.
- Note pour plus tard : la cible de production (ex. Cloudflare/OpenNext) ajoutera ses propres
  contraintes (taille de bundle, runtime) — on les traitera au moment de la bascule, pas maintenant.

## Commandes

```bash
# Scaffold initial : Next.js standard (PAS de create-cloudflare à ce stade)
npx create-next-app@latest forgeons-demain   # TypeScript, App Router

npm run dev                    # dev local
npm run build                  # build de production standard Next.js
# Déploiement : connecter le dépôt Git à Vercel (git push → déploiement + preview par PR),
# ou en CLI : npx vercel   /   npx vercel --prod
```

## Structure de dépôt cible

```
forgeons-demain/
├── CLAUDE.md
├── concept-plateforme-programmes.md    # spec produit
├── next.config.ts                      # config Next.js standard (pas de config d'hébergeur ici)
├── design/                             # wireframes exportés (PNG)
├── methodologie/                       # référentiels de chiffrage versionnés
│   ├── v1/{budget.json, ecologie.json}
│   └── README.md
├── src/
│   ├── app/
│   │   ├── (public)/                   # pages publiques (SSG + cache)
│   │   │   ├── programme/[slug]/
│   │   │   ├── programme/[slug]/budget/
│   │   │   ├── programme/[slug]/empreinte/
│   │   │   └── decouvrir/
│   │   ├── (app)/editeur/[programId]/  # espace authentifié
│   │   └── api/                        # routes API
│   ├── lib/
│   │   ├── db/{schema.ts, client.ts, queries/}   # accès données abstrait
│   │   ├── auth/                       # Auth.js
│   │   └── chiffrage/{budget.ts, ecologie.ts, types.ts}  # moteur déterministe
│   ├── components/
│   └── types/
└── (plus tard) miroir Git de transparence : cron d'export des programmes publics
    — via une abstraction interne, hébergeur-agnostique (cron Vercel ou Worker Cloudflare)
```
