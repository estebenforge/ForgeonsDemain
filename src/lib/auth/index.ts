import NextAuth from "next-auth";
import Credentials from "next-auth/providers/credentials";
import GitHub from "next-auth/providers/github";
import Google from "next-auth/providers/google";
import type { Provider } from "next-auth/providers";
import type { Badge } from "@/types";
import { getStore } from "@/lib/db";

// Auth.js (NextAuth v5). Providers GitHub/Google activés dès que les secrets sont
// fournis en variables d'environnement standard (aucun binding propriétaire).
// Un provider « Développement » permet de se connecter comme un compte du seed
// pour tester les rôles sans app OAuth — on passe au vrai OAuth sans changer de code.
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
    id: "dev",
    name: "Développement",
    credentials: { userId: { label: "Utilisateur", type: "text" } },
    authorize: async (creds) => {
      const id = typeof creds?.userId === "string" ? creds.userId : "";
      const user = await getStore().getUser(id);
      if (!user) return null;
      return { id: user.id, name: user.name, email: user.email, badge: user.badge };
    },
  }),
);

export const { handlers, auth, signIn, signOut } = NextAuth({
  providers,
  pages: { signIn: "/connexion" },
  callbacks: {
    async jwt({ token, user, account }) {
      // Connexion « dev » : l'id renvoyé est déjà notre id de domaine.
      if (user) {
        token.uid = (user as { id?: string }).id;
        token.badge = (user as { badge?: Badge }).badge;
      }
      // Connexion OAuth : relier par e-mail à un compte du domaine si possible.
      if (account && account.provider !== "dev" && token.email) {
        const domain = await getStore().getUserByEmail(String(token.email));
        if (domain) {
          token.uid = domain.id;
          token.badge = domain.badge;
        } else {
          token.badge = "anonyme";
        }
      }
      return token;
    },
    async session({ session, token }) {
      if (session.user) {
        session.user.id = (token.uid as string) ?? "";
        session.user.badge = (token.badge as Badge) ?? "anonyme";
      }
      return session;
    },
  },
});
