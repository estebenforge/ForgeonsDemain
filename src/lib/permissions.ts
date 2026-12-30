import type { MeasureStatus, Role } from "@/types";

// Logique de permissions communauté — sans dépendance serveur.
// Utilisable côté client ET côté serveur.

export const ROLE_RANK: Record<Role, number> = {
  proprietaire: 0,
  collaborateur: 1,
  gestionnaire_budget: 2,
  referent: 2,
  moderateur: 3,
  contributeur: 4,
  auditeur: 5,
};

export const ROLE_LABELS: Record<Role, string> = {
  proprietaire: "Propriétaire",
  collaborateur: "Collaborateur",
  gestionnaire_budget: "Gestionnaire budget",
  referent: "Référent de bloc",
  moderateur: "Modérateur",
  contributeur: "Contributeur",
  auditeur: "Auditeur",
};

export const MEASURE_STATUS_LABELS: Record<MeasureStatus, string> = {
  idee: "Idée",
  redaction: "En rédaction",
  a_chiffrer: "À chiffrer",
  relecture: "En relecture",
  validee: "Validée",
};

export const MEASURE_STATUS_ORDER: MeasureStatus[] = [
  "idee",
  "redaction",
  "a_chiffrer",
  "relecture",
  "validee",
];

/**
 * Vérifie si `myRole` peut attribuer `newRole` à un utilisateur dont le rôle
 * actuel est `targetCurrentRole` (null = pas encore membre).
 * Règle stricte : un non-propriétaire ne peut jamais modifier un pair ou un supérieur.
 */
export function canAssignRole(
  myRole: Role,
  targetCurrentRole: Role | null,
  newRole: Role,
): boolean {
  if (myRole === "proprietaire") {
    return assignableRoles(myRole).includes(newRole);
  }
  if (targetCurrentRole !== null && ROLE_RANK[targetCurrentRole] <= ROLE_RANK[myRole]) {
    return false;
  }
  return assignableRoles(myRole).includes(newRole);
}

/** Vérifie si `myRole` peut retirer un membre dont le rôle est `targetRole`. */
export function canRemoveMember(myRole: Role, targetRole: Role): boolean {
  if (myRole === "proprietaire") return targetRole !== "proprietaire";
  if (myRole === "collaborateur") {
    return ROLE_RANK[targetRole] > ROLE_RANK["collaborateur"];
  }
  if (myRole === "moderateur") {
    return targetRole === "contributeur";
  }
  return false;
}

/** Rôles qu'un acteur peut attribuer à d'autres. */
export function assignableRoles(myRole: Role): Role[] {
  if (myRole === "proprietaire") {
    return [
      "proprietaire",
      "collaborateur",
      "gestionnaire_budget",
      "referent",
      "moderateur",
      "contributeur",
    ];
  }
  if (myRole === "collaborateur") {
    return [
      "collaborateur",
      "gestionnaire_budget",
      "referent",
      "moderateur",
      "contributeur",
    ];
  }
  if (myRole === "moderateur") {
    return ["contributeur"];
  }
  return [];
}

/** Peut gérer le chiffrage budgétaire officiel, les scénarios macro et les liens financiers. */
export function canEditBudget(role: Role | null): boolean {
  return (
    role === "proprietaire" ||
    role === "collaborateur" ||
    role === "gestionnaire_budget"
  );
}

/** Peut éditer un bloc précis (propriétaire/collaborateur global, ou référent scopé). */
export function canEditBloc(
  role: Role | null,
  scopedBlocIds: readonly string[],
  blocId: string,
): boolean {
  if (role === "proprietaire" || role === "collaborateur") return true;
  if (role === "referent") return scopedBlocIds.includes(blocId);
  return false;
}

/** Peut modérer les débats/commentaires (épingler, résoudre, verrouiller, masquer). */
export function canModerateThreads(role: Role | null): boolean {
  return (
    role === "proprietaire" ||
    role === "collaborateur" ||
    role === "referent" ||
    role === "moderateur"
  );
}
