import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { currentUserId } from "@/lib/auth/guards";
import { createOrganizationAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function OrganisationsPage() {
  const userId = await currentUserId();
  if (!userId) redirect("/connexion?next=/organisations");

  const orgs = await getStore().listUserOrganizations(userId);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="label">Espaces collectifs</div>
            <h1 className="mt-1 text-2xl font-semibold">Organisations & Partis</h1>
            <p className="mt-1 text-sm text-encre-muted">
              Rattachez vos programmes à un parti, mouvement ou collectif plutôt qu&apos;à un compte individuel.
            </p>
          </div>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_340px]">
          <section className="space-y-3">
            <div className="label">Vos organisations ({orgs.length})</div>
            {orgs.length === 0 ? (
              <div className="card p-6 text-sm text-encre-muted">
                Vous n&apos;appartenez encore à aucune organisation. Créez votre premier espace collectif à droite.
              </div>
            ) : (
              orgs.map((org) => (
                <Link
                  key={org.id}
                  href={`/organisations/${org.slug}`}
                  className="card block p-5 transition hover:border-encre-muted"
                >
                  <div className="flex items-center justify-between gap-3">
                    <h2 className="text-lg font-semibold">{org.name}</h2>
                    <span className="rounded-full border border-trait bg-creme-100 px-2.5 py-0.5 text-xs text-encre-muted">
                      {org.myRole === "admin" ? "Administrateur" : "Membre"}
                    </span>
                  </div>
                  {org.description && (
                    <p className="mt-1 text-sm text-encre-soft">{org.description}</p>
                  )}
                </Link>
              ))
            )}
          </section>

          <aside className="card p-5">
            <div className="label mb-3">Créer une organisation</div>
            <form action={createOrganizationAction} className="space-y-3">
              <div>
                <label className="label mb-1 block text-[10px]" htmlFor="org-name">
                  Nom du parti / collectif *
                </label>
                <input
                  id="org-name"
                  name="name"
                  required
                  minLength={2}
                  maxLength={120}
                  className="field text-sm"
                  placeholder="Ex. Collectif Transition 2027"
                />
              </div>
              <div>
                <label className="label mb-1 block text-[10px]" htmlFor="org-desc">
                  Présentation
                </label>
                <textarea
                  id="org-desc"
                  name="description"
                  rows={3}
                  className="field text-sm"
                  placeholder="Ligne politique, territoire, objet…"
                />
              </div>
              <div>
                <label className="label mb-1 block text-[10px]" htmlFor="org-web">
                  Site web (optionnel)
                </label>
                <input
                  id="org-web"
                  name="websiteUrl"
                  type="url"
                  className="field text-sm"
                  placeholder="https://…"
                />
              </div>
              <button type="submit" className="btn btn-primary w-full">
                Créer l&apos;organisation
              </button>
            </form>
          </aside>
        </div>
      </main>
    </>
  );
}
