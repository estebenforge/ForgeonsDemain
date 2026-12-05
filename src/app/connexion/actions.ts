"use server";

import { isDevAuthEnabled, oauthProviders, signIn, signOut } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/auth/guards";

// Actions de connexion / déconnexion (redirigent après coup).

export async function devSignInAction(formData: FormData) {
  if (!isDevAuthEnabled) {
    throw new Error("La connexion de développement est désactivée en production.");
  }
  await signIn("dev", {
    userId: String(formData.get("userId") ?? ""),
    redirectTo: safeRedirectPath(String(formData.get("next") ?? "")),
  });
}

export async function oauthSignInAction(formData: FormData) {
  const provider = String(formData.get("provider") ?? "");
  const allowed = oauthProviders.some((p) => p.id === provider);
  if (!allowed) {
    throw new Error("Fournisseur d'authentification non autorisé.");
  }
  await signIn(provider, {
    redirectTo: safeRedirectPath(String(formData.get("next") ?? "")),
  });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/decouvrir" });
}
