import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import type { Provider } from "next-auth/providers";
import type { Badge } from "@/types";
import { getStore } from "@/lib/db";
import {
  consumeMagicLinkAndGetUser,
  isMagicLinkEnabled,
} from "./magic-link";

/**
 * Le provider de démonstration sans mot de passe est STRICTEMENT désactivé en production.
 * En local uniquement, il nécessite explicitement ENABLE_DEV_AUTH=true.
 */
export const isDevAuthEnabled =
  process.env.NODE_ENV !== "production" &&
  process.env.ENABLE_DEV_AUTH === "true";

const providers: Provider[] = [];

/** Fournisseurs OAuth réellement configurés (pour l'affichage de la page connexion). */
export const oauthProviders: { id: string; name: string }[] = [];

if (process.env.AUTH_GITHUB_ID && process.env.AUTH_GITHUB_SECRET) {
  providers.push(GitHub);
  oauthProviders.push({ id: "github", name: "GitHub" });
}
if (process.env.AUTH_GOOGLE_ID && process.env.AUTH_GOOGLE_SECRET) {
  providers.push(Google);
  oauthProviders.push({ id: "google", name: "Google" });
}

providers.push(
  Credentials({
    id: "magic-link",
    name: "Lien magique email",
    credentials: {
      email: { label: "Email", type: "email" },
      token: { label: "Jeton", type: "text" },
    },
    authorize: async (creds) => {
      if (!isMagicLinkEnabled()) return null;
      const email = typeof creds?.email === "string" ? creds.email : "";
      const token = typeof creds?.token === "string" ? creds.token : "";
      const user = await consumeMagicLinkAndGetUser({ email, token });
      if (!user) return null;
      return { id: user.id, name: user.name, email: user.email, badge: user.badge };
    },
  }),
);

if (isDevAuthEnabled) {
  providers.push(
    Credentials({
      id: "dev",
      name: "Développement",
      credentials: { userId: { label: "Utilisateur", type: "text" } },
      authorize: async (creds) => {
        if (!isDevAuthEnabled) return null;
        const id = typeof creds?.userId === "string" ? creds.userId : "";
        const user = await getStore().getUser(id);
        if (!user) return null;
        return { id: user.id, name: user.name, email: user.email, badge: user.badge };
      },
    }),
  );
}

export const { handlers, auth, signIn, signOut } = NextAuth({
  trustHost: true,
  providers,
  pages: { signIn: "/connexion" },
  callbacks: {
    async signIn({ account, profile, user }) {
      if (!account) return false;
      if (account.provider === "dev") {
        return isDevAuthEnabled;
      }
      if (account.provider === "magic-link") {
        return isMagicLinkEnabled() && Boolean(user?.id);
      }
      const email =
        typeof profile?.email === "string"
          ? profile.email
          : typeof user?.email === "string"
            ? user.email
            : "";
      if (!email) return false;

      // Exiger une adresse email vérifiée côté fournisseur OAuth avant toute liaison de compte
      if (account.provider === "google") {
        const verified = (profile as { email_verified?: boolean } | undefined)
          ?.email_verified;
        if (verified !== true) return false;
      }
      return true;
    },
    async jwt({ token, user, account, profile }) {
      if ((account?.provider === "dev" || account?.provider === "magic-link") && user) {
        token.uid = (user as { id?: string }).id;
        token.badge = (user as { badge?: Badge }).badge ?? "anonyme";
        return token;
      }

      if (account && account.provider !== "dev" && account.provider !== "magic-link") {
        const email =
          typeof profile?.email === "string"
            ? profile.email
            : typeof token.email === "string"
              ? token.email
              : "";
        if (email && account.providerAccountId) {
          const domainUser = await getStore().upsertOAuthUser({
            provider: account.provider,
            providerAccountId: account.providerAccountId,
            email,
            name:
              typeof user?.name === "string" && user.name.trim()
                ? user.name.trim()
                : email.split("@")[0] || "Utilisateur",
            image: typeof user?.image === "string" ? user.image : null,
            emailVerified: new Date(),
          });
          token.uid = domainUser.id;
          token.badge = domainUser.badge;
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        const uid = (token.uid as string) ?? "";
        if (uid) {
          try {
            const fresh = await getStore().getUser(uid);
            if (!fresh || fresh.email?.endsWith("@anonymized.invalid")) {
              session.user.id = "";
              session.user.name = "";
              session.user.email = "";
              session.user.badge = "anonyme";
              return session;
            }
            session.user.id = fresh.id;
            session.user.name = fresh.name;
            session.user.badge = fresh.badge;
            return session;
          } catch {
            // Fallback tolérant si la DB est momentanément indisponible
          }
        }
        session.user.id = uid;
        session.user.badge = (token.badge as Badge) ?? "anonyme";
      }
      return session;
    },
  },
});
