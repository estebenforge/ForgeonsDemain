import { notFound } from "next/navigation";
import type { Program, Role } from "@/types";
import { getStore } from "@/lib/db";
import { auth } from "./index";
import {
  assignableRoles,
  canAssignRole,
  canEditBloc,
  canEditBudget,
  canModerateThreads,
  canRemoveMember,
} from "@/lib/permissions";

// Gardes d'autorisation, côté serveur uniquement.

export {
  assignableRoles,
  canAssignRole,
  canEditBloc,
  canEditBudget,
  canModerateThreads,
  canRemoveMember,
};

/** Valide un chemin de redirection interne (empêche les open-redirects). */
export function safeRedirectPath(raw: string | null | undefined, fallback = "/decouvrir"): string {
  if (!raw) return fallback;
  const trimmed = raw.trim();
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return fallback;
  }
  return trimmed;
}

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

/** Droit d'écriture globale sur l'arbre : propriétaire ou collaborateur. */
export function canEdit(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur";
}

/** Peut ouvrir l'éditeur (propriétaire, collaborateur ou référent de bloc). */
export function canAccessEditor(role: Role | null): boolean {
  return role === "proprietaire" || role === "collaborateur" || role === "referent";
}

/** Vérifie les droits d'édition sur un bloc donné (supporte `referent` scopé). */
export async function requireBlocEditor(
  programId: string,
  blocId: string,
): Promise<{ userId: string; role: Role }> {
  const uid = await requireAuth();
  const store = getStore();
  const role = await store.getRole(programId, uid);
  if (canEdit(role)) return { userId: uid, role: role! };
  if (role === "referent") {
    const scoped = await store.getUserScopedBlocIds(programId, uid);
    if (canEditBloc(role, scoped, blocId)) {
      return { userId: uid, role };
    }
  }
  throw new Error("Accès refusé : vous n'avez pas les droits d'édition sur ce bloc.");
}

/** Vérifie si l'utilisateur courant a le droit de lire un programme (public, membre, OU jeton embargo valide). */
export async function canReadProgram(
  program: Program,
  previewToken?: string | null,
): Promise<{
  allowed: boolean;
  role: Role | null;
  userId: string | null;
  isPreviewMode: boolean;
}> {
  const userId = await currentUserId();
  const role = userId ? await getStore().getRole(program.id, userId) : null;
  if (program.visibility === "public") {
    return { allowed: true, role, userId, isPreviewMode: false };
  }
  const isMember = role !== null || (userId !== null && program.ownerId === userId);
  if (isMember) {
    return { allowed: true, role, userId, isPreviewMode: false };
  }
  if (previewToken && previewToken.trim().length >= 16) {
    const valid = await getStore().verifyPreviewToken(program.id, previewToken);
    if (valid) {
      return { allowed: true, role: null, userId, isPreviewMode: true };
    }
  }
  return { allowed: false, role: null, userId, isPreviewMode: false };
}

/**
 * Charge un programme par slug et applique le contrôle de visibilité privé/public
 * (ou lien de prévisualisation sous embargo `?preview=...`).
 * Retourne `notFound()` (jamais `403`) si absent ou privé non autorisé,
 * afin de ne jamais révéler l'existence d'un brouillon privé.
 */
export async function requireProgramReadBySlug(
  slug: string,
  previewToken?: string | null,
): Promise<{
  program: Program;
  role: Role | null;
  userId: string | null;
  isPreviewMode: boolean;
}> {
  const program = await getStore().getProgramBySlug(slug);
  if (!program) notFound();
  const access = await canReadProgram(program, previewToken);
  if (!access.allowed) notFound();
  return {
    program,
    role: access.role,
    userId: access.userId,
    isPreviewMode: access.isPreviewMode,
  };
}

/** Exige un rôle d'édition sur le programme, sinon lève. */
export async function requireEditor(programId: string): Promise<void> {
  const role = await roleFor(programId);
  if (!canEdit(role)) {
    throw new Error("Accès refusé : droits d'édition requis sur ce programme.");
  }
}

/** Exige un rôle autorisé à gérer le budget officiel (propriétaire, collaborateur ou gestionnaire budget). */
export async function requireBudgetEditor(programId: string): Promise<void> {
  const role = await roleFor(programId);
  if (!canEditBudget(role)) {
    throw new Error("Accès refusé : droits de gestion du budget requis sur ce programme.");
  }
}

/** Exige un utilisateur connecté. Renvoie son id. */
export async function requireAuth(): Promise<string> {
  const uid = await currentUserId();
  if (!uid) throw new Error("Connexion requise.");
  return uid;
}

/** Exige le rôle propriétaire sur ce programme. */
export async function requireOwner(programId: string): Promise<void> {
  const role = await roleFor(programId);
  if (role !== "proprietaire") {
    throw new Error("Accès refusé : action réservée au propriétaire du programme.");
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
    throw new Error("Droits insuffisants pour gérer la communauté.");
  }
  return role;
}
