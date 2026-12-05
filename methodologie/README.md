# Méthodologie de chiffrage — référentiels versionnés

Le moteur de chiffrage (`src/lib/chiffrage/`) est **déterministe et auditable** : il ne
produit jamais un chiffre inventé. Il calcule les totaux d'un chiffrage d'ensemble
(Budget, Empreinte écologique) **contre une version figée** de méthodologie stockée ici.

## Principe

Chaque chiffrage d'ensemble (`COSTING`) référence une `version` de méthodologie
(`v1`, `v2`, …). Le calcul est **rejouable** : mêmes entrées + même version =
mêmes sorties. Si la méthodologie change, on crée une **nouvelle version** ; les
chiffrages existants restent rattachés à leur version d'origine (reproductibilité),
et les attestations d'auditeurs qui les visent restent valides tant que la version
ne bouge pas.

## Contenu d'une version

- `budget.json` — hypothèses macro (croissance, inflation, prix du CO₂, élasticités)
  et paramètres de trajectoire. Sources : PLF, data.gouv.fr, INSEE.
- `ecologie.json` — facteurs d'émission et paramètres multi-capitaux
  (CO₂ en t eq, sols en m², biodiversité, eau). Source principale : Base Carbone ADEME,
  « budget vert » de l'État, indicateurs d'artificialisation.

## Règles non négociables (voir CLAUDE.md)

- **€ et écologie ne sont jamais fusionnés** en un score unique.
- **Les capitaux écologiques ne se compensent pas** entre eux (CO₂, sols, biodiversité, eau
  sont calculés et affichés séparément).
- Le chiffrage **par mesure** est indicatif ; l'équilibre réel se calcule **au niveau de
  l'ensemble** (ces référentiels), jamais en additionnant des mesures isolées.
- Chaque chiffre doit rester **traçable jusqu'à sa source** (clé de facteur → référentiel).
