# Méthodologie de chiffrage — référentiels versionnés

Le moteur de chiffrage (`src/lib/chiffrage/`) est **déterministe et auditable** : mêmes entrées + même version de méthodologie = mêmes sorties. Il ne produit jamais de chiffre inventé.

## Principe de versioning

Chaque chiffrage ou évaluation référence une version figée (`v1`, `v2`, …) :
- `v1/` — référentiel initial prototype (4 capitaux physiques). Conservé pour compatibilité ascendante.
- `v2/` *(cible MVP)* — **Budget structuré normalisé** + **Écologie en 2 étages** :
  1. **Étage 1 (systématique)** : grille du **Budget Vert de l'État** (6 axes mappés aux 9 limites planétaires, 5 états non compensables : `favorable`, `mixte`, `neutre`, `defavorable`, `non-evalue`, critères objectifs I4CE / PLF / Taxonomie UE).
  2. **Étage 2 (optionnel, sourcé)** : quantification physique normalisée (`CO₂` en Mt/an, `Sols` en ha, `Eau` en Mm³/an) basée sur la Base Carbone ADEME, le CEREMA (ZAN) et les Agences de l'eau.

Quand une méthodologie évolue, on crée une nouvelle version (`v3/`, …) sans modifier les anciennes : les révisions publiées et les attestations d'auditeurs restent reproductibles et traçables.

## Règles non négociables (voir `CLAUDE.md`)

- **€ et écologie ne sont jamais fusionnés** en un score unique.
- **Zéro compensation entre axes écologiques** (et zéro compensation entre mesures favorables et défavorables sur un même axe : les montants et décomptes défavorables restent affichés séparément).
- **Transparence des manques** : une mesure non chiffrée (`null`) ou `non-evalue` est comptabilisée explicitement comme telle, jamais assimilée à `0 €` ou `neutre`.
- **Traçabilité** : chaque chiffre ou qualification doit pouvoir citer sa source (`http`/`https`) et sa clé de référentiel.
