import { SiteHeader } from "@/components/SiteHeader";
import { VerifBadge } from "@/components/ui";
import { getStore } from "@/lib/db";
import { auth, isDevAuthEnabled, oauthProviders } from "@/lib/auth";
import { safeRedirectPath } from "@/lib/auth/guards";
import type { Role } from "@/types";
import { devSignInAction, oauthSignInAction, signOutAction } from "./actions";

const ROLE_FR: Record<Role, string> = {
  proprietaire: "propriétaire",
  collaborateur: "collaborateur",
  referent: "référent de bloc",
  moderateur: "modérateur",
  contributeur: "contributeur",
  auditeur: "auditeur",
};

export const dynamic = "force-dynamic";

export default async function ConnexionPage({
  searchParams,
}: {
  searchParams: Promise<{ next?: string }>;
}) {
  const { next } = await searchParams;
  const safeNext = safeRedirectPath(next, "/decouvrir");
  const session = await auth();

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

        {oauthProviders.length > 0 ? (
          <div className="mt-6 space-y-2">
            <div className="label">Se connecter avec</div>
            {oauthProviders.map((p) => (
              <form key={p.id} action={oauthSignInAction}>
                <input type="hidden" name="provider" value={p.id} />
                <input type="hidden" name="next" value={safeNext} />
                <button className="btn w-full">Continuer avec {p.name}</button>
              </form>
            ))}
          </div>
        ) : (
          !isDevAuthEnabled && (
            <div className="card mt-6 p-4 text-sm text-encre-muted">
              Les connexions OAuth (Google / GitHub) et Magic Link email ne sont pas
              encore configurées sur cette instance.
            </div>
          )
        )}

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
