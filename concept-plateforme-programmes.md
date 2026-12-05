# Forgeons Demain — Spécification Produit (v0.2)

*« Le GitHub des programmes politiques ».*

---

## 1. Vision & pari produit

Une plateforme open source où partis, collectifs et candidats **conçoivent, débattent, chiffrent et publient** leur programme brique par brique — d'abord en atelier collaboratif privé, puis en public avec une transparence inspirée d'une forge : traçabilité des idées, paternité assumée, désaccords explicités, et **double chiffrage** (€ et impact écologique) vérifiable.

Le pari : transformer le programme politique d'un PDF figé et descendant en un **commun structuré, débattu, versionné et auditable**, où l'argument se gagne sur la clarté des arbitrages plutôt que sur le slogan.

---

## 2. Structure d'un programme

### Hiérarchie éditoriale

```
Organisation (Parti / Mouvement / Collectif)
└── Programme
    ├── Avant-propos / Préambule          (récit, cap, vision générale)
    ├── Bloc                              (grande thématique — ex. « Vivre libre et citoyen »)
    │   ├── Chapitre                      (sous-thème — ex. « Démocratie et institutions »)
    │   │   ├── Intention                 (objectif politique + « le sens » = le pourquoi)
    │   │   │   ├── Mesure clé ★          (LA mesure phare qui incarne l'intention)
    │   │   │   └── Mesures               (briques autonomes, chiffrables, forkables)
```

Chaque mesure porte aussi un **statut éditorial interne** (`idee` → `redaction` → `a_chiffrer` → `relecture` → `validee`) pour permettre à un parti de piloter l'avancement de son programme avant publication, ainsi que des **liens optionnels** vers d'autres mesures (`financee_par`, `depend_de`, `en_tension_avec`).

### Vues dérivées (communication & campagne)

Référencent les mesures par `measureId` (jamais de duplication) :
- **Top X des mesures** — synthèse des mesures phares.
- **Les premiers jours de mandat** (`jour-1`, `semaine-1`, `cent-jours` + véhicule juridique) — mise en œuvre immédiate, avec cumul indicatif calculé en direct.
- **Exports de campagne** — version imprimable / PDF (programme complet, Top X, Premiers jours, Budget/Empreinte) et export Markdown / JSON (garantit au parti la propriété et la réversibilité de ses données).

---

## 3. Collaboration : Forge, Forum & Gouvernance démocratique

On reprend la *philosophie* d'une forge (rôles, débats, propositions, révisions, forks, étoiles) sur une **base relationnelle** comme source de vérité (pas de Git au runtime, pas de three-way merge ni de fusion silencieuse).

### Espace Débat / Forum à 2 niveaux
1. **Discussions contextuelles** attachées à n'importe quel nœud (Bloc, Chapitre, Intention, Mesure) : notes de contexte, sources, points de blocage — avec visibilité **interne** (atelier privé du parti) ou **publique** (une fois publié), fils de réponses et statut résolu/ouvert.
2. **Forum général du programme** (`/programme/[slug]/debats`) : débats transverses avant même qu'une mesure n'existe, avec conversion en 1 clic vers une **Proposition**.

### Propositions & Règles d'adoption paramétrables
- **Cycle d'une proposition** : `proposée → en débat / en vote → seuil atteint → adoptée / refusée` (retirable par l'auteur tant qu'elle est active).
- **Diff fiable** : une proposition édite directement la cible et le diff est **calculé côté serveur** (pas de résumé déclaratif déconnecté du changement réel).
- **Vote à seuil simple (configurable par programme)** :
  - mode **seuil fixe** : ex. `≥ 10 votes Pour`,
  - ou mode **pourcentage** : ex. `≥ 60 % de Pour` (avec minimum de votants et durée optionnels),
  - contrôle d'ouverture des propositions : *membres uniquement* ou *ouvert à tous* (anti-spam/anti-raid).
- **Adoption humaine & historique append-only** : l'adoption crée automatiquement une **nouvelle révision** (`ProgramVersion`) ; un refus peut être motivé publiquement.

### Rôles & permissions
- **Organisation** : administrateur / membre permanent.
- **Programme** :
  - `proprietaire` — contrôle total, publication privé → public, règles de vote, adoption finale.
  - `collaborateur` — édite directement le brouillon du programme.
  - `referent` *(scopé sur un ou plusieurs Blocs)* — pilote une commission thématique sans pouvoir modifier le reste du programme.
  - `moderateur` — modère les débats/commentaires et trie les propositions.
  - `contributeur` — rôle attribué/mérité dès qu'une proposition est adoptée.
  - `auditeur` *(badge vérifié requis)* — signe des attestations sourcées sur les chiffrages.

### Brouillon privé → Publication versionnée
- Un programme naît en **privé** (`visibility: "prive"`), totalement invisible hors de ses membres (possibilité de partager un **lien de prévisualisation privée** sous jeton pour relecture interne ou presse sous embargo).
- La publication fige une **révision publique** choisie (`v1.0`). Les travaux suivants restent en brouillon jusqu'à la prochaine publication (`v1.1`). Le retour en privé après publication est quasi-irréversible.

---

## 4. Le double chiffrage : € + Écologie (signature du produit)

**Règle absolue** : € et écologie ne sont **jamais** fusionnés en un score unique, et les axes écologiques ne se **compensent jamais** entre eux. Les mesures non encore chiffrées sont affichées explicitement comme telles (jamais comptées à `0 €`).

### Volet 1 — Chiffrage budgétaire (€)
- **Par mesure (indicatif et structuré)** : montant numérique normalisé + unité (`k€`, `M€`, `Md€`), nature (`depense`, `recette`, `redeploiement`), horizon (`annuel`, `mandat`, `ponctuel`), fourchette basse/haute optionnelle, sources vérifiables.
- **Page Budget (chiffrage d'ensemble)** : agrège dépenses, recettes et redéploiements, affiche la couverture (% de mesures chiffrées), expose les hypothèses macro (croissance, effets de retour) et les simulations alternatives citoyennes votables.

### Volet 2 — Chiffrage écologique à 2 étages (Budget Vert + Limites planétaires)

Pour rester **objectif, auditable et réaliste à remplir** (sans inventer des « bons/mauvais points » arbitraires ni forcer des calculs impossibles sur 9 limites mondiales), le volet écologique fonctionne en **2 étages complémentaires** :

#### Étage 1 — Qualification systématique : grille **Budget Vert de l'État** (6 axes mappés aux 9 limites planétaires)

| Axe opérationnel (Budget Vert / Taxonomie UE) | Limites planétaires associées |
| :--- | :--- |
| 1. **Climat — atténuation (GES)** | Changement climatique *(+ acidification des océans)* |
| 2. **Adaptation au changement climatique** | Résilience physique aux dérèglements climatiques |
| 3. **Eau (ressource & qualité)** | Utilisation de l'eau douce + cycles biogéochimiques (N/P) |
| 4. **Économie circulaire, déchets & ressources** | Entités nouvelles / extraction de ressources |
| 5. **Pollutions (air, sols, santé)** | Aérosols atmosphériques + pollutions chimiques *(+ ozone)* |
| 6. **Biodiversité & occupation des sols** | Érosion de la biodiversité + changement d'usage des sols |

Chaque mesure est qualifiée sur les axes qu'elle touche selon les **5 états officiels du Budget Vert** (critères objectifs documentés dans `methodologie/v2/`) :
- 🟢 **Favorable** — réduit directement la pression sur cet axe.
- 🟡 **Mixte / Indirect** — effet positif conditionnel ou effets contradictoires sur cet axe.
- ⚪ **Neutre** *(par défaut — zéro friction de saisie)* — sans impact direct.
- 🔴 **Défavorable** — augmente directement la pression sur cet axe.
- ❓ **Non évalué / Incertain** — impact probable mais pas encore documenté.

**Tableau de bord « Empreinte écologique »** : pour chaque axe séparément (sans compensation), affichage des **montants budgétaires (€)** ET du **nombre de mesures** (y compris mesures réglementaires sans coût €) répartis en *Favorable / Mixte / Défavorable / Non évalué*.

#### Étage 2 — Quantification physique optionnelle (sourcée)
Quand des données publiques fiables existent (Base Carbone ADEME, SNBC, CEREMA/ZAN, Agences de l'eau), une mesure peut en plus porter des indicateurs physiques normalisés :
- **CO₂** (`Mt CO₂eq / an`)
- **Sols** (`ha` artificialisés / renaturés)
- **Eau** (`Mm³ / an`)

### Crédibilité : Popularité vs Attestations
- **Étoiles (`STAR`)** : popularité / découverte uniquement (programme ou mesure).
- **Attestations (`ATTESTATION`)** : position sourcée d'un auditeur vérifié (*atteste / réserve / conteste*) sur un chiffrage ou une qualification Budget Vert, épinglée à une révision + version de méthodologie (marquée périmée dès modification).
- **Le propriétaire fait foi** pour la version officielle ; les contre-chiffrages et contestations sourcées restent visibles à côté.

---

## 5. Architecture & principes techniques

- **Base relationnelle = source de vérité** : **PostgreSQL 18** (`infra-postgres` sur le VPS) accédé via **Prisma** derrière une couche d'abstraction `DataStore` (`src/lib/db/`), garantissant une portabilité totale (zéro lock-in fournisseur).
- **Auth accessible à tous** : **Magic Link email** (MailerSend, indispensable pour les militants/élus sans compte GitHub) + **OAuth Google / GitHub** + invitations par lien.
- **Hébergement actuel** : **VPS Hostinger + Coolify** (`https://forgeonsdemain.inter-sign.com`), conteneur Docker standard et portable (limites strictes CPU/RAM pour cohabiter avec la prod client), sauvegardes Postgres hors-VPS. Possibilité ultérieure de CDN/edge (ex. Cloudflare) sans réécrire le code métier.
- **Évolutions V2 (hors MVP Premier Parti Pilote)** : comparateur multi-programmes avancé, miroir Git public automatisé par cron, serveur MCP + rédaction assistée par IA (soumise au garde-fou : *l'IA rédige, le moteur déterministe chiffre, l'humain valide*).
