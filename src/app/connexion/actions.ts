"use server";

import { signIn, signOut } from "@/lib/auth";

// Actions de connexion / déconnexion (redirigent après coup).

export async function devSignInAction(formData: FormData) {
  await signIn("dev", {
    userId: String(formData.get("userId") ?? ""),
    redirectTo: String(formData.get("next") || "/decouvrir"),
  });
}

export async function oauthSignInAction(formData: FormData) {
  await signIn(String(formData.get("provider") ?? ""), {
    redirectTo: String(formData.get("next") || "/decouvrir"),
  });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/decouvrir" });
}
