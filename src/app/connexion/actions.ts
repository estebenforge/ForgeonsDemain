"use server";

import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { AuthError } from "next-auth";
import { z } from "zod";
import { isDevAuthEnabled, oauthProviders, signIn, signOut } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/auth/guards";
import {
  isMagicLinkEnabled,
  issueAndSendMagicLink,
  normalizeEmail,
} from "@/lib/auth/magic-link";

const emailSchema = z.string().trim().email("Adresse email invalide.").max(254);

async function resolveAppBaseUrl(): Promise<string> {
  const configured = (process.env.APP_URL || process.env.AUTH_URL || "").trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  const h = await headers();
  const proto = h.get("x-forwarded-proto") || "https";
  const host = h.get("x-forwarded-host") || h.get("host");
  if (host) {
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}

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

export async function requestMagicLinkAction(formData: FormData) {
  const safeNext = safeRedirectPath(String(formData.get("next") ?? ""), "/decouvrir");
  if (!isMagicLinkEnabled()) {
    redirect(`/connexion?error=mail_disabled&next=${encodeURIComponent(safeNext)}`);
  }

  const parsed = emailSchema.safeParse(String(formData.get("email") ?? ""));
  if (!parsed.success) {
    redirect(`/connexion?error=invalid_email&next=${encodeURIComponent(safeNext)}`);
  }

  const email = normalizeEmail(parsed.data);
  const baseUrl = await resolveAppBaseUrl();

  try {
    await issueAndSendMagicLink({ email, baseUrl, next: safeNext });
  } catch (err) {
    console.error("[auth] Magic link send failed:", err);
    redirect(`/connexion?error=mail_failed&next=${encodeURIComponent(safeNext)}`);
  }

  redirect(
    `/connexion?sent=1&email=${encodeURIComponent(email)}&next=${encodeURIComponent(safeNext)}`,
  );
}

export async function verifyMagicLinkAction(formData: FormData) {
  const email = normalizeEmail(String(formData.get("email") ?? ""));
  const token = String(formData.get("token") ?? "").trim();
  const safeNext = safeRedirectPath(String(formData.get("next") ?? ""), "/decouvrir");

  if (!email || !token) {
    redirect(`/connexion?error=invalid_token&next=${encodeURIComponent(safeNext)}`);
  }

  try {
    await signIn("magic-link", {
      email,
      token,
      redirectTo: safeNext,
    });
  } catch (err) {
    if (err instanceof AuthError) {
      redirect(`/connexion?error=invalid_token&next=${encodeURIComponent(safeNext)}`);
    }
    throw err;
  }
}

export async function signOutAction() {
  await signOut({ redirectTo: "/decouvrir" });
}
