import type { Role } from "@/types";
import { getStore } from "@/lib/db";
import { auth } from "./index";
import {
  assignableRoles,
  canAssignRole,
  canRemoveMember,
} from "@/lib/permissions";

// Gardes d'autorisation, côté serveur uniquement.

// Ré-exporte les helpers de permissions pour les Server Actions qui les importent depuis ici.
export { assignableRoles, canAssignRole, canRemoveMember };

/** Session courante → id de domaine (ou null si non connecté). */
export async function currentUserId(): Promise<string | null> {
  const session = await auth();
  return session?.user?.id || null;
}

/** Rôle de l'utilisateur courant sur un programme (null si non connecté / non membre). */
export async function roleFor(programId: string): Promise<Role | null> {
  const uid = await currentUserId();
  if (!uid) return null;
  return getStore().getRole(programId, uid);
}

/** Droit d'écriture directe sur l'arbre : propriétaire ou collaborateur. */
export function canEdit(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur";
}

/**
 * Exige un rôle d'édition sur le programme, sinon lève. À appeler en tête de
 * chaque Server Action d'écriture — le contrôle d'accès est ainsi côté serveur,
 * jamais seulement dans l'UI.
 */
export async function requireEditor(programId: string): Promise<void> {
  const role = await roleFor(programId);
  if (!canEdit(role)) {
    throw new Error("Accès refusé : droits d'édition requis sur ce programme.");
  }
}

/** Exige un utilisateur connecté (tout le monde peut proposer). Renvoie son id. */
export async function requireAuth(): Promise<string> {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  return uid;
}

/**
 * Exige le rôle propriétaire : « le propriétaire engage le programme » (accepter/
 * refuser une proposition). Jamais de fusion automatique.
 */
export async function requireOwner(programId: string): Promise<void> {
  const role = await roleFor(programId);
  if (role !== "proprietaire") {
    throw new Error("Seul le proprietaire peut accepter ou refuser une proposition.");
  }
}

/** Exige un droit de gestion communauté (modérateur au minimum). Retourne le rôle. */
export async function requireModerator(programId: string): Promise<Role> {
  const role = await roleFor(programId);
  if (
    role !== "proprietaire" &&
    role !== "collaborateur" &&
    role !== "moderateur"
  ) {
    throw new Error("Droits insuffisants pour gerer la communaute.");
  }
  return role;
}
