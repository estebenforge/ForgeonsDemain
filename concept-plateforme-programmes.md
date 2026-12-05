# Forgeons Demain — Concept consolidé

*« Le GitHub des programmes politiques ».*

*Document de travail v0.1 — à forker, amender, versionner.*

---

## La vision en une phrase

Une plateforme ouverte où candidats et partis rédigent, chiffrent et défendent leur programme **en public**, brique par brique, avec une transparence et une réutilisabilité inspirées de Git — et où chaque mesure est jugée non seulement sur son coût en euros, mais aussi sur son impact écologique réel.

## Le pari

Transformer le programme politique d'un **objet figé et descendant** (un PDF de campagne qu'on ne peut ni vérifier ni comparer) en un **commun ouvert, remixable et chiffré**, où l'argument se gagne sur la transparence des chiffres plutôt que sur le slogan.

La greffe Git apporte précisément ce qui manque au débat : traçabilité des idées, paternité assumée, désaccords explicités plutôt que cachés, et possibilité de comparer deux visions ligne à ligne.

---

## Le modèle : comment ça marche

### Structure détaillée d'un programme

Le programme suit une hiérarchie inspirée de *L'Avenir en commun* (2022), considéré comme un modèle de structuration claire et de chiffrage d'ensemble :

```
Programme
├── Avant-propos / Préambule          (le récit, le cap, la vision générale)
├── Bloc                              (grande partie — ex. « Vivre libre et citoyen »)
│   ├── Chapitre                      (sous-thème — ex. « Démocratie et institutions »)
│   │   ├── Intention                 (l'objectif politique — ex. « La révolution citoyenne dans les médias »)
│   │   │   ├── Le « sens »           (explication : pourquoi cette intention, ce qu'elle vise)
│   │   │   ├── Mesure clé ★          (LA mesure phare qui incarne l'intention)
│   │   │   ├── Mesure
│   │   │   └── Mesure
│   │   └── Intention…
│   └── Chapitre…
└── Bloc…
```

Les niveaux, du plus narratif au plus concret :

- **Avant-propos / Préambule** → le récit d'ensemble, le cap, la philosophie générale du programme.
- **Bloc** → une grande partie thématique.
- **Chapitre** → un sous-thème à l'intérieur du bloc.
- **Intention** → l'objectif politique, accompagné de son **« sens »** : un texte qui explique *pourquoi* cette intention existe et ce qu'elle cherche à transformer. C'est le niveau qui donne la cohérence — les mesures découlent de l'intention.
- **Mesures** → les propositions concrètes rattachées à une intention. Parmi elles, **une mesure clé (★)** est mise en avant comme celle qui incarne le mieux l'intention.

Chaque mesure reste une brique autonome : on peut la liker, la forker dans un autre programme, et la rattacher à un chiffrage. La **mesure clé** sert à la lisibilité et à la communication (voir les vues synthétiques plus bas).

### Observations et commentaires

À chaque niveau (bloc, chapitre, intention, mesure), on peut attacher des **observations / commentaires** : notes de contexte, justifications, références, points de débat, réserves. Ils sont distincts du contenu engageant du programme — c'est l'espace de discussion et d'annotation autour de la matière, sans l'alourdir.

### Vues synthétiques (communication)

À part de l'arborescence complète, deux vues éditoriales **dérivées du programme** (les mesures y sont *référencées*, pas dupliquées — la source reste le programme complet). Elles permettent de communiquer vite et de se faire une idée sans tout lire :

- **Top X des mesures** → une sélection des mesures phares, pour donner l'essentiel en un coup d'œil.
- **Les premiers jours de mandat** → ce qui serait fait immédiatement (ex. « les 100 premiers jours »), pour incarner la mise en œuvre concrète.

Ces vues se construisent par sélection/épinglage à partir des mesures existantes : toute mise à jour d'une mesure se répercute automatiquement, et on garde la traçabilité vers le programme complet.

### Le modèle de collaboration : la philosophie d'une forge, sans Git au runtime

C'est le cœur de la mécanique. À retenir : on veut la *philosophie* d'une forge (GitHub/GitLab) — propositions, rôles, étoiles, fork, visibilité — **pas** les internes d'un VCS, et surtout **pas de fusion automatique**. La fusion est une décision humaine et curatée du propriétaire.

- **Tout le monde peut proposer** (nouvelle mesure, correction, chiffrage alternatif) via une *proposition* — une « pull request » qui est en réalité un simple objet + une machine à états (proposée → en revue → acceptée / refusée ; retirable par l'auteur).
- **Le propriétaire engage le programme** : il décide ce qu'il accepte. Accepter applique le diff comme **nouvelle révision** (historique append-only). Il met son nom sur ses choix.
- **Le fork au niveau de la mesure** : copier une mesure = un *snapshot indépendant* + un pointeur de provenance (`copied_from`). On garde le graphe « dérivé de » et le compteur de réutilisation, sans dépendre de Git.
- **L'historique est public** : qui a proposé quoi, quand, retenu ou écarté.

Les rôles (un par utilisateur et par programme) : **propriétaire** (tout, fusionne, bascule la visibilité), **collaborateur** (invité, écrit directement), **contributeur** (statut *mérité* dès qu'une proposition est acceptée), **auditeur** (badge vérifié requis ; atteste/conteste les chiffrages — voir plus bas), et tout **utilisateur** (voir public, forker, étoiler, proposer).

Deux signaux de qualité volontairement séparés : la **popularité** (étoiles, sur un programme *ou* une mesure isolée) et la **crédibilité** (attestations d'auditeurs sur les chiffrages). La foule fait remonter ; les experts valident. C'est ce qui évite le concours de likes.

L'**attestation** est une entité de plein droit : elle vise un chiffrage précis, porte une position (*atteste* / *conteste*), une justification sourcée et un poids dérivé du badge, et reste épinglée à une révision + une version de méthodo (si le chiffrage change, l'attestation devient périmée).

Le candidat reste pleinement responsable de son programme, mais sa fabrication devient visible et contributive.

### Modèle de données (entités principales)

- **USER** — compte ; `badge` (candidat / expert / anonyme).
- **PROGRAM** — `owner`, `visibility` (privé/public), `forked_from` (lignée).
- **BLOC → CHAPTER → INTENTION → MEASURE** — la hiérarchie ; `INTENTION.key_measure` pointe la mesure clé ; `MEASURE.copied_from` = provenance (snapshot).
- **COSTING** — un chiffrage d'ensemble ; `kind` (budget / écologique), `is_official` (celui du propriétaire vs alternatives communautaires), rattaché à une **METHODOLOGY** (`version`) pour la reproductibilité.
- **PROPOSITION** — `author`, `state` (proposée → en revue → acceptée/refusée ; retirée).
- **ATTESTATION** — `auditor`, `costing`, `stance` (atteste/conteste) ; épinglée à une révision + une version de méthodo.
- **STAR** — `user` + cible (programme *ou* mesure).
- **MEMBERSHIP** — `program` + `user` + `role` (propriétaire / collaborateur / contributeur / auditeur).

Visibilité privé → public : on publie **à partir d'une révision choisie** (brouillons antérieurs non exposés) ; le retour en privé est quasi-irréversible, surtout si des forks existent déjà.

### Le double chiffrage : la signature du projet

Chaque mesure porte **deux chiffrages, jamais fusionnés en un seul score** :

1. **Chiffrage financier (€)** — coût ou recette **indicatif** attaché à la mesure, à titre de repère. ⚠️ Ce montant par mesure n'est qu'une indication : l'équilibre budgétaire ne se calcule **jamais** en additionnant des mesures isolées (voir la page Budget dédiée plus bas).
2. **Chiffrage écologique multi-capitaux** — plusieurs axes distincts et **non-substituables** :
   - émissions de CO₂ (t CO₂eq),
   - artificialisation des sols (m²),
   - impact biodiversité,
   - usage de l'eau / ressources,
   - etc.

Principe directeur (issu de la comptabilité écologique type CARE / multi-capitaux) : on **ne compense pas** un capital par un autre. Une mesure peu coûteuse mais destructrice pour la biodiversité doit le montrer noir sur blanc. C'est ce qui force le débat sur les **arbitrages réels**.

### Qui fait foi sur les chiffres

- Le **chiffrage du propriétaire fait foi** pour la version officielle du programme.
- Les **chiffrages alternatifs de la communauté** restent visibles à côté, classés par votes.
- Pas de fausse neutralité algorithmique : de la **responsabilité assumée** (le candidat signe ses chiffres) doublée d'une **transparence radicale** (toutes les contre-expertises sont consultables).

### La page Budget : un chiffrage d'ensemble, jamais mesure par mesure

C'est un principe central du produit : **budgétiser des mesures indépendamment n'a aucun sens.** L'équilibre se construit globalement — les dépenses nouvelles, les recettes nouvelles, les redéploiements, les gages, et l'horizon temporel (annuel, sur le quinquennat) ne se comprennent qu'ensemble.

D'où une **page Budget séparée**, qui est au programme ce que le « chiffrage d'ensemble » de *L'Avenir en commun* (2022) était à ses mesures — référence explicite, jugée exemplaire sur ce point :

- Elle agrège les chiffrages **au niveau du programme entier**, pas par simple addition de cases.
- Elle distingue **dépenses / recettes / redéploiements** et présente le **solde et la trajectoire** (par année, sur le mandat).
- Elle assume les **hypothèses macro** (croissance, effets de retour, etc.) de façon explicite et sourcée.
- Comme pour les mesures : le **chiffrage du propriétaire fait foi**, et la communauté peut proposer des **simulations budgétaires alternatives** de l'ensemble, visibles et votables.

Le lien entre les deux niveaux : les montants indicatifs par mesure **alimentent** la page Budget comme points de départ, mais c'est la page Budget qui porte la cohérence et le solde réels.

### La page Empreinte écologique : le pendant écologique du Budget

Exactement comme pour le budget, le programme dispose d'une **page de chiffrage écologique d'ensemble**, séparée et construite globalement. Le même principe s'applique : additionner l'impact écologique de mesures isolées ne dit pas grand-chose ; ce qui compte, c'est la trajectoire de l'ensemble.

Sa spécificité (issue de la comptabilité écologique multi-capitaux) : elle ne produit **pas un score unique** mais une **trajectoire par capital, sans compensation entre eux** :

- émissions de CO₂ (t CO₂eq),
- artificialisation des sols (m²),
- impact biodiversité,
- usage de l'eau / ressources,
- etc.

Comme la page Budget : le **chiffrage du propriétaire fait foi**, les montants indicatifs par mesure l'alimentent, et la communauté peut proposer des **simulations écologiques alternatives** de l'ensemble, visibles et votables. Les deux pages — Budget et Empreinte écologique — forment ainsi le double tableau de bord du programme : *combien ça coûte* et *ce que ça fait aux écosystèmes*, côte à côte.

---

## Fonctionnalités clés

- **Éditeur de programme modulaire** : composer en blocs/mesures, glisser-déposer, double chiffrage intégré.
- **Bibliothèque de mesures** : piocher et forker des mesures existantes.
- **Pull requests & versioning** : proposer, discuter, fusionner, tracer.
- **Comparateur de programmes** : deux programmes côte à côte — mesures communes (forkées de la même source), divergences, soldes € et écologiques. (Valeur journalistique et citoyenne énorme.)
- **Likes / votes** : servent uniquement à **classer et faire découvrir** les mesures et programmes. Ils n'ont **aucun poids sur la validation des chiffres** — choix délibéré pour éviter que la plateforme devienne un concours de démagogie.
- **Comptes ouverts à tous, avec badges de vérification** : distinguer un vrai candidat, un expert reconnu, un anonyme.
- **Page Budget dédiée** : chiffrage d'ensemble du programme (dépenses/recettes/solde/trajectoire), avec simulations alternatives de la communauté.
- **Page Empreinte écologique dédiée** : chiffrage écologique d'ensemble, multi-capitaux et sans compensation, avec simulations alternatives de la communauté.
- **Vues synthétiques** : « Top X des mesures » et « Premiers jours de mandat », dérivées du programme pour communiquer sans tout lire.
- **Observations / commentaires** attachables à chaque niveau (bloc, chapitre, intention, mesure).

---

## Le socle de crédibilité : la méthodo de chiffrage

Pour un outil « sérieux » destiné à de vrais candidats à l'échelle **nationale**, la crédibilité des chiffres est la promesse centrale. Plutôt qu'inventer une méthodo maison contestable, s'appuyer sur des référentiels publics existants, avec une **méthodologie ouverte et documentée** :

- **Données budgétaires** : projet de loi de finances (PLF), data.gouv.fr, INSEE.
- **Écologie** : Base Carbone de l'ADEME (facteurs d'émission), méthodologie du « budget vert » de l'État (qui classe déjà les dépenses sur plusieurs axes environnementaux), indicateurs d'artificialisation des sols.

Règle d'or : **chaque chiffre doit être traçable jusqu'à sa source et sa méthode**. C'est ce qui distingue l'outil d'un simple tableur d'opinions.

---

## Open source, stack technique & hébergement zéro coût

Le projet est **open source** (la licence exacte importe peu à ce stade) et conçu pour **démarrer gratuitement et scaler à moindre coût**.

**La décision d'architecture (mise à jour).** On a d'abord envisagé Git comme backend ; on l'écarte. Git versionne du texte, pas des objets sémantiques, il forke des dépôts entiers (alors qu'on veut forker *une mesure*), et nos requêtes phares sont relationnelles/graphe (réutilisation d'une mesure, classement cross-programme, lignée). Réimplémenter un « Git-like » serait pire encore (le three-way merge est un gouffre) — et inutile puisqu'on ne veut **pas de fusion automatique**.

Conclusion retenue : **une base de données est la source de vérité** (objets sémantiques, requêtes natives, fork au niveau de la mesure, bonne UX), et **Git devient un simple miroir de transparence** : un export public régulier (YAML/Markdown chaîné) que n'importe qui peut cloner et auditer.

**Le levier de scalabilité.** Un programme public est un *document quasi-statique* : on lit bien plus qu'on n'écrit. On rend donc le chemin de lecture **statique + caché à l'edge**, et seules les actions rares (éditer, étoiler, proposer) touchent la base. Le coûteux — servir les lectures — devient gratuit.

Stack recommandée (gratuite au départ) :

- **Frontend → Next.js** (React), déployé sur **Cloudflare Workers via l'adaptateur OpenNext** (`@opennextjs/cloudflare`). Choix assumé pour le **vivier de contributeurs** (React est l'écosystème le plus large) — au prix d'une étape de build en plus vs un framework natif Cloudflare. Pages publiques en **génération statique + cache edge**. ⚠️ Garder le bundle serveur **< 3 Mio** (limite du worker en plan gratuit ; 10 Mio à 5 $/mois) — donc dépendances serveur légères.
- **Compute → Cloudflare Workers** (edge ; palier gratuit ~100 000 requêtes/jour) pour l'API et les actions.
- **Source de vérité → une base relationnelle unique.**
  - *Défaut recommandé* : **Neon** (Postgres serverless) — CTE récursives confortables pour le graphe de lignée, plein-texte, `pgvector` (retrouver des mesures similaires), et **branching de base par pull request** pour le workflow de dev. Cold start ~1-3 s en gratuit, sans impact car le chemin de lecture public est caché.
  - *Alternative* : **Cloudflare D1** (SQLite) si l'on préfère la simplicité tout-Cloudflare et le zéro egress. Garder la couche d'accès aux données **abstraite** pour que le choix reste réversible.
- **Auth → Auth.js** (open source, multi-fournisseurs GitHub/Google) plutôt qu'une auth maison — gagne du temps et pose les badges de vérification. (Gotcha OpenNext : `cookies()` de `next/headers` ne marche pas dans `middleware.ts` sur Workers ; gérer la session côté route.)
- **Moteur de chiffrage → librairie TypeScript côté navigateur** : déterministe, auditable, rejouable, calculée contre une **version de méthodologie versionnée** (facteurs ADEME, hypothèses budgétaires). Gratuit *et* socle de crédibilité.
- **Miroir Git de transparence → un Worker cron** (gratuit) qui exporte périodiquement les programmes publics vers un dépôt GitHub public.

**Hébergeur : Cloudflare, choix confirmé** après comparaison (Vercel / Netlify / Cloudflare). Raison structurelle : la bande passante statique est illimitée même en gratuit et sans frais d'egress (la bande passante n'est pas le produit de Cloudflare), donc **aucune facture surprise** sur un pic de trafic — là où Vercel facture ~40 $/100 Go au-delà du forfait, et où son plan gratuit Hobby est réservé à l'usage **non commercial** (rédhibitoire pour une plateforme publique). Vercel ne l'emporterait que sur l'expérience Next.js pure. Les vraies limites du gratuit Cloudflare ne sont pas la bande passante mais le compute : requêtes Workers (100 k/j), lectures D1 (5 M/j), builds (500/mois), bundle 3 Mio, et un *fair use* (pas de streaming vidéo ni gros fichiers sur le CDN). L'architecture « lecture statique + cache » garde justement ces compteurs bas.

Pourquoi ça scale sans exploser les coûts : lecture-intensif + cacheable + zéro egress + edge. Le coût grimpe avec les *écritures* (rares), pas les *lectures* (cachées). Le premier palier payant n'arrive qu'avec une vraie traction, et la montée est à l'usage (~5 $/mois), sans paliers brutaux.

**Nom retenu : Forgeons Demain.** « Forgeons » évoque la *forge* (le terme technique d'une plateforme d'hébergement Git, façon GitLab/Codeberg) tout en étant un impératif collectif accessible à tous ; « Demain » ajoute l'horizon, reste neutre et évite les connotations partisanes (« l'Avenir » → LFI, « Ensemble » → majorité). Nom d'usage court : *Forgeons*. À réserver : `forgeonsdemain.org` (et `.fr`), org GitHub `forgeonsdemain`. Voisinages connus (non bloquants) : `forgeons.org` (collectif open source promouvant Forgejo) et l'association locale « Forgeons l'avenir ». Vérifier domaine + INPI avant de figer.

---

## Risques et nœuds à surveiller

- **Crédibilité = tout.** Un chiffrage manifestement faux qui passe inaperçu peut décrédibiliser la plateforme entière. → méthodo ouverte + contre-expertise communautaire visible.
- **Neutralité de la plateforme.** Si elle héberge tous les bords, elle doit être *perçue* comme non-partisane, sinon les partis fuient. → implications sur la gouvernance et le statut juridique (association ? structure à but non lucratif ? open source ?).
- **Modération & abus.** Comptes ouverts → faux candidats, spam de PR, trolls. → badges + modération + droits de merge réservés au propriétaire limitent déjà beaucoup les dégâts.
- **Complexité pour l'utilisateur.** Le double chiffrage multi-axes peut effrayer. → le mode débutant (ordres de grandeur) vs mode expert (vraies données) est la bonne réponse.

---

## Le MVP : par où commencer

**Premier module à construire : l'éditeur de programme (blocs + double chiffrage).**

C'est le bon choix : c'est le cœur de valeur, ce qui existe nulle part ailleurs, et ce qui peut fonctionner **même seul** (un candidat peut s'en servir pour structurer et chiffrer son programme sans qu'il y ait encore de communauté).

Séquençage suggéré :

1. **MVP** — éditeur blocs/mesures + double chiffrage (mode débutant d'abord, ordres de grandeur).
2. **V2** — partage public d'un programme + likes/découverte + badges.
3. **V3** — fork & pull requests (la mécanique collaborative).
4. **V4** — comparateur de programmes + mode expert avec données sourcées.
5. **V5** — chiffrages alternatifs communautaires votés.
6. **V6** — serveur MCP + génération assistée par IA (voir ci-dessous).

Logique : on prouve la valeur individuelle avant la valeur de réseau.

### Sur la feuille de route : génération de programme assistée par IA (via MCP)

Objectif : exposer les opérations de Forgeons Demain (créer un programme, ajouter blocs / chapitres / intentions / mesures, rédiger « le sens », renseigner les chiffrages indicatifs) sous forme d'un **serveur MCP**. Un assistant IA peut alors aider un utilisateur à **construire son programme en langage naturel** : il décrit sa vision, l'IA propose une arborescence structurée, des intentions avec leur « sens » et des mesures, directement dans la plateforme.

Deux garde-fous à intégrer dès la conception :

- **L'IA rédige, elle ne chiffre pas.** Les montants € et écologiques doivent toujours passer par le **moteur de chiffrage déterministe** (contre une version de méthodo), jamais par un chiffre « halluciné ». L'IA peut proposer une mesure ; c'est le moteur qui la chiffre.
- **Traçabilité.** Tout contenu généré par IA doit être **marqué comme tel** et rester une proposition que l'utilisateur (le propriétaire) valide explicitement — cohérent avec la logique « le propriétaire engage le programme, pas d'acceptation automatique ».

Bonus d'architecture : comme le MCP réutilise exactement les mêmes opérations que l'éditeur (au-dessus de la base source de vérité), il ne demande pas de backend spécifique — c'est une **façade sur l'API existante**, à construire une fois l'éditeur et le modèle de données stabilisés.

---

## Questions encore ouvertes (pour la prochaine itération)

- **Modèle de données fin** : comment représenter les dépendances/conflits entre mesures ? Quand on forke une mesure, son chiffrage suit-il, et reste-t-il lié à la source ? (À spécifier sous forme de schéma de fichiers YAML/JSON.)
- **Granularité du chiffrage écologique** : combien de capitaux au lancement ? lesquels sont prioritaires (CO₂ + artificialisation semblent les plus tangibles) ?
- **Tenue dans la durée du « zéro coût »** : les paliers gratuits couvrent largement le démarrage ; identifier à l'avance le premier point de bascule (CI, recherche, trafic) en cas de fort succès.
- **Identité du projet** : **Forgeons Demain** (retenu). Reste à sécuriser : domaine `forgeonsdemain.org`/`.fr`, org GitHub `forgeonsdemain`, dépôt INPI.
