import { apiJson } from "@/lib/api/auth";

export const dynamic = "force-dynamic";

/** Point d'entrée auto-documenté de l'API REST v1 (pour agents IA & intégrations). */
export async function GET() {
  return apiJson({
    name: "Forgeons Demain REST API",
    version: "v1",
    auth: {
      type: "Bearer",
      header: "Authorization: Bearer fd_live_...",
      altHeader: "X-API-Key: fd_live_...",
      manageKeysUrl: "/parametres/api",
    },
    principles: [
      "Toutes les écritures modifient le brouillon du programme ou créent des propositions — jamais de publication publique automatique ni d'adoption sans validation humaine.",
      "Les droits d'une clé API héritent strictement des rôles du compte (propriétaire, collaborateur, référent de bloc, contributeur).",
      "Le paramètre [id] accepte indifféremment l'identifiant (ex. p-xxxx) ou le slug du programme.",
    ],
    endpoints: [
      { method: "GET", path: "/api/v1/me", description: "Profil utilisateur, organisations et programmes accessibles" },
      { method: "GET", path: "/api/v1/programs", description: "Lister les programmes accessibles (?mine=1 pour vos programmes uniquement)" },
      { method: "POST", path: "/api/v1/programs", description: "Créer un nouveau programme (brouillon privé)" },
      { method: "GET", path: "/api/v1/programs/:id", description: "Lire l'arbre complet, la gouvernance et le Double Chiffrage v2 + Budget Vert" },
      { method: "PATCH", path: "/api/v1/programs/:id", description: "Modifier titre, résumé ou avant-propos du brouillon" },
      { method: "DELETE", path: "/api/v1/programs/:id", description: "Supprimer un programme (propriétaire uniquement)" },
      { method: "POST", path: "/api/v1/programs/:id/blocs", description: "Ajouter un bloc thématique" },
      { method: "PATCH", path: "/api/v1/programs/:id/blocs/:blocId", description: "Modifier un bloc (titre, intro, sources)" },
      { method: "DELETE", path: "/api/v1/programs/:id/blocs/:blocId", description: "Supprimer un bloc et son contenu" },
      { method: "POST", path: "/api/v1/programs/:id/blocs/:blocId/chapters", description: "Ajouter un chapitre dans un bloc" },
      { method: "PATCH", path: "/api/v1/programs/:id/chapters/:chapterId", description: "Modifier un chapitre" },
      { method: "DELETE", path: "/api/v1/programs/:id/chapters/:chapterId", description: "Supprimer un chapitre" },
      { method: "POST", path: "/api/v1/programs/:id/chapters/:chapterId/intentions", description: "Ajouter une intention dans un chapitre" },
      { method: "PATCH", path: "/api/v1/programs/:id/intentions/:intentionId", description: "Modifier une intention (titre, sens, mesure clé, sources)" },
      { method: "DELETE", path: "/api/v1/programs/:id/intentions/:intentionId", description: "Supprimer une intention" },
      { method: "POST", path: "/api/v1/programs/:id/intentions/:intentionId/measures", description: "Ajouter une mesure (texte, statut, sources, budgetV2, ecoV2)" },
      { method: "PATCH", path: "/api/v1/programs/:id/measures/:measureId", description: "Modifier une mesure (texte, statut, sources, budgetV2, ecologieV2)" },
      { method: "PATCH", path: "/api/v1/programs/:id/measures/batch", description: "Mettre à jour jusqu'à 250 mesures en une transaction" },
      { method: "DELETE", path: "/api/v1/programs/:id/measures/:measureId", description: "Supprimer une mesure" },
      { method: "GET", path: "/api/v1/programs/:id/relations", description: "Lister les liens entre mesures (financee_par, depend_de, en_tension_avec)" },
      { method: "POST", path: "/api/v1/programs/:id/relations", description: "Créer un lien entre deux mesures" },
      { method: "DELETE", path: "/api/v1/programs/:id/relations", description: "Supprimer un lien entre mesures" },
      { method: "GET", path: "/api/v1/programs/:id/premiers-jours", description: "Lire la sélection Premiers jours du mandat" },
      { method: "POST", path: "/api/v1/programs/:id/premiers-jours", description: "Enregistrer la sélection Premiers jours (jour-1, semaine-1, cent-jours)" },
      { method: "GET", path: "/api/v1/programs/:id/propositions", description: "Lister les propositions d'amendement" },
      { method: "POST", path: "/api/v1/programs/:id/propositions", description: "Soumettre une proposition d'amendement (jamais fusionnée automatiquement)" },
      { method: "GET", path: "/api/v1/programs/:id/debats", description: "Lister les fils de débat" },
      { method: "POST", path: "/api/v1/programs/:id/debats", description: "Ouvrir un fil de débat (interne ou public)" },
      { method: "POST", path: "/api/v1/programs/:id/versions", description: "Enregistrer une version figée du brouillon (sans publication automatique)" },
    ],
  });
}
