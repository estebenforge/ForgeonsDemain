import type { Role } from "@/types";

// Logique de permissions communauté — sans dépendance serveur.
// Utilisable côté client ET côté serveur.

export const ROLE_RANK: Record<Role, number> = {
  proprietaire: 0,
  collaborateur: 1,
  moderateur: 2,
  contributeur: 3,
  auditeur: 4,
};

export const ROLE_LABELS: Record<Role, string> = {
  proprietaire: "Propriétaire",
  collaborateur: "Collaborateur",
  moderateur: "Modérateur",
  contributeur: "Contributeur",
  auditeur: "Auditeur",
};

/**
 * Vérifie si `myRole` peut attribuer `newRole` à un utilisateur dont le rôle
 * actuel est `targetCurrentRole` (null = pas encore membre).
 * Règle stricte : un non-propriétaire ne peut jamais modifier un pair ou un supérieur
 * (empêche un modérateur de rétrograder un collaborateur puis de le retirer).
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
  if (myRole === "proprietaire")
    return ["proprietaire", "collaborateur", "moderateur", "contributeur"];
  if (myRole === "collaborateur")
    return ["collaborateur", "moderateur", "contributeur"];
  if (myRole === "moderateur") return ["contributeur"];
  return [];
}
