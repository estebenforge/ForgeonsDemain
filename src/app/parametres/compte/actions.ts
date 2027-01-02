"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { signOut } from "@/lib/auth";
import { requireAuth } from "@/lib/auth/guards";
import { getStore } from "@/lib/db";

const updateNameSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Le nom d'affichage doit contenir au moins 2 caractères.")
    .max(80, "Le nom d'affichage ne doit pas dépasser 80 caractères."),
});

export async function updateDisplayNameAction(input: {
  name: string;
}): Promise<{ ok: true; name: string } | { ok: false; error: string }> {
  const userId = await requireAuth();
  const parsed = updateNameSchema.safeParse(input);
  if (!parsed.success) {
    return {
      ok: false,
      error: parsed.error.issues[0]?.message ?? "Nom d'affichage invalide.",
    };
  }

  const updated = await getStore().updateUserName(userId, parsed.data.name);
  if (!updated) {
    return { ok: false, error: "Compte introuvable." };
  }

  revalidatePath("/parametres/compte");
  revalidatePath("/decouvrir");
  revalidatePath("/mes-programmes");
  return { ok: true, name: updated.name };
}

export async function deleteAccountAction(input: {
  confirmation: string;
}): Promise<{ ok: false; error: string } | never> {
  const userId = await requireAuth();
  if (input.confirmation.trim().toUpperCase() !== "SUPPRIMER") {
    return {
      ok: false,
      error: "Tapez exactement SUPPRIMER pour confirmer la suppression de votre compte.",
    };
  }

  await getStore().deleteUserAccount(userId);
  await signOut({ redirectTo: "/decouvrir" });
  // signOut redirige ; fallback de sécurité pour TypeScript
  return { ok: false, error: "Déconnexion en cours…" };
}
