import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { VerifBadge } from "@/components/ui";
import { getStore } from "@/lib/db";
import { auth, isDevAuthEnabled, oauthProviders } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/auth/guards";
import { isMagicLinkEnabled, MAGIC_LINK_TTL_MINUTES } from "@/lib/auth/magic-link";
import type { Role } from "@/types";
import {
  devSignInAction,
  oauthSignInAction,
  requestMagicLinkAction,
  signOutAction,
} from "./actions";

const ROLE_FR: Record<Role, string> = {
  proprietaire: "propriétaire",
  collaborateur: "collaborateur",
  referent: "référent de bloc",
  moderateur: "modérateur",
  contributeur: "contributeur",
  auditeur: "auditeur",
};

const ERROR_MESSAGES: Record<string, string> = {
  invalid_email: "Veuillez saisir une adresse email valide.",
  invalid_token:
    "Ce lien de connexion est invalide, déjà utilisé ou expiré. Demandez un nouveau lien ci-dessous.",
  mail_disabled:
    "La connexion par lien magique email n'est pas encore activée sur cette instance.",
  mail_failed:
    "Impossible d'envoyer l'email pour le moment. Réessayez dans quelques instants.",
};

export const dynamic = "force-dynamic";

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{
    next?: string;
    sent?: string;
    email?: string;
    error?: string;
  }>;
}) {
  const { next, sent, email, error } = await searchParams;
  const safeNext = safeRedirectPath(next, "/decouvrir");
  const session = await auth();
  const magicLinkEnabled = isMagicLinkEnabled();
  const errorMessage = error ? ERROR_MESSAGES[error] : undefined;

  // Ne jamais charger ni exposer la liste des utilisateurs hors mode dev explicite
  const devMemberships = isDevAuthEnabled
    ? await (async () => {
        const users = await getStore().listUsers();
        const programs = await getStore().listPublicPrograms();
        return Promise.all(
          users.map(async (u) => {
            const parts: string[] = [];
            for (const p of programs) {
              const r = await getStore().getRole(p.id, u.id);
              if (r) parts.push(`${ROLE_FR[r]} de ${p.title}`);
            }
            return {
              user: u,
              role: parts.length
                ? parts.join(" · ")
                : "sans rôle — peut créer un programme",
            };
          }),
        );
      })()
    : [];

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-6 py-10">
        <h1 className="text-2xl font-semibold">Connexion</h1>
        <p className="mt-1 text-sm text-encre-muted">
          Les badges de vérification (candidat, expert) et les droits d&apos;édition
          dépendent du compte connecté.
        </p>

        {session?.user && (
          <div className="card mt-5 flex items-center justify-between p-4">
            <div className="text-sm">
              Connecté : <b>{session.user.name}</b>{" "}
              <VerifBadge badge={session.user.badge} verified />
            </div>
            <form action={signOutAction}>
              <button className="btn">Se déconnecter</button>
            </form>
          </div>
        )}

        {sent === "1" && (
          <div className="card mt-5 border-eco/40 bg-eco/5 p-4 text-sm">
            <p className="font-medium">Lien de connexion envoyé</p>
            <p className="mt-1 text-encre-muted">
              Un lien à usage unique (valable {MAGIC_LINK_TTL_MINUTES}&nbsp;minutes) vient
              d&apos;être envoyé{email ? <> à <b>{email}</b></> : ""}. Pensez à vérifier
              vos courriers indésirables si vous ne le voyez pas.
            </p>
          </div>
        )}

        {errorMessage && (
          <div className="card mt-5 border-red-300 bg-red-50/70 p-4 text-sm text-red-900">
            {errorMessage}
          </div>
        )}

        {magicLinkEnabled && (
          <form action={requestMagicLinkAction} className="card mt-6 space-y-3 p-5">
            <div className="label">Connexion par email (lien magique)</div>
            <p className="text-xs text-encre-muted">
              Sans mot de passe : nous vous envoyons un lien sécurisé à usage unique.
            </p>
            <input type="hidden" name="next" value={safeNext} />
            <div>
              <label htmlFor="magic-email" className="sr-only">
                Adresse email
              </label>
              <input
                id="magic-email"
                name="email"
                type="email"
                required
                autoComplete="email"
                placeholder="vous@exemple.fr"
                defaultValue={email ?? ""}
                className="w-full rounded-md border border-trait bg-surface px-3 py-2 text-sm"
              />
            </div>
            <button type="submit" className="btn btn-primary w-full">
              Recevoir un lien de connexion
            </button>
          </form>
        )}

        {oauthProviders.length > 0 && (
          <div className="mt-6 space-y-2">
            <div className="label">
              {magicLinkEnabled ? "Ou se connecter avec" : "Se connecter avec"}
            </div>
            {oauthProviders.map((p) => (
              <form key={p.id} action={oauthSignInAction}>
                <input type="hidden" name="provider" value={p.id} />
                <input type="hidden" name="next" value={safeNext} />
                <button className="btn w-full">Continuer avec {p.name}</button>
              </form>
            ))}
          </div>
        )}

        {!magicLinkEnabled && oauthProviders.length === 0 && !isDevAuthEnabled && (
          <div className="card mt-6 p-4 text-sm text-encre-muted">
            Les connexions OAuth (Google / GitHub) et Magic Link email ne sont pas
            encore configurées sur cette instance.
          </div>
        )}

        <p className="mt-6 text-xs text-encre-muted">
          En vous connectant, vous acceptez nos{" "}
          <Link href="/cgu" className="underline hover:text-encre">
            conditions d&apos;utilisation
          </Link>{" "}
          et notre{" "}
          <Link href="/confidentialite" className="underline hover:text-encre">
            politique de confidentialité
          </Link>
          .
        </p>

        {isDevAuthEnabled && (
          <div className="mt-6">
            <div className="label mb-2">
              Comptes de développement local (ENABLE_DEV_AUTH=true)
            </div>
            <div className="card divide-y divide-trait">
              {devMemberships.map(({ user, role }) => (
                <form
                  key={user.id}
                  action={devSignInAction}
                  className="flex items-center gap-3 p-3"
                >
                  <input type="hidden" name="userId" value={user.id} />
                  <input type="hidden" name="next" value={safeNext} />
                  <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-creme-300 text-encre-faint">
                    {user.name.charAt(0)}
                  </div>
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 text-sm font-medium">
                      {user.name}
                      <VerifBadge badge={user.badge} verified={user.verified} />
                    </div>
                    <div className="truncate text-xs text-encre-muted">{role}</div>
                  </div>
                  <button className="btn btn-primary shrink-0">Se connecter</button>
                </form>
              ))}
            </div>
          </div>
        )}
      </main>
    </>
  );
}
