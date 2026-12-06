import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { currentUserId } from "@/lib/auth/guards";
import { safeHttpUrl } from "@/lib/validation";
import { createOrgProgramAction } from "../actions";

export const dynamic = "force-dynamic";

export default async function OrganizationDetailPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();
  const org = await store.getOrganizationBySlug(slug);
  if (!org) notFound();

  const userId = await currentUserId();
  const myRole = userId ? await store.getOrganizationRole(org.id, userId) : null;
  const isMember = myRole !== null;

  const [programs, members] = await Promise.all([
    store.listOrganizationPrograms(org.id, isMember),
    isMember ? store.listOrganizationMembers(org.id) : Promise.resolve([]),
  ]);

  const memberUsers = await Promise.all(
    members.map(async (m) => ({
      ...m,
      user: await store.getUser(m.userId),
    })),
  );

  const safeWebsite = safeHttpUrl(org.websiteUrl);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="label">
          <Link href="/organisations" className="hover:underline">
            Organisations
          </Link>{" "}
          / {org.slug}
        </div>
        <div className="mt-1 flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">{org.name}</h1>
            {org.description && (
              <p className="mt-1 max-w-2xl text-sm text-encre-soft">{org.description}</p>
            )}
            {safeWebsite && (
              <a
                href={safeWebsite}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-2 inline-block text-xs text-verifie hover:underline"
              >
                ↗ {safeWebsite}
              </a>
            )}
          </div>
          {myRole && (
            <span className="rounded-full border border-verifie/40 bg-verifie/10 px-3 py-1 text-xs text-verifie">
              {myRole === "admin" ? "Administrateur" : "Membre"}
            </span>
          )}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_320px]">
          <section className="space-y-3">
            <div className="label">Programmes ({programs.length})</div>
            {programs.length === 0 ? (
              <div className="card p-6 text-sm text-encre-muted">
                Aucun programme {isMember ? "" : "public "}pour cette organisation.
              </div>
            ) : (
              programs.map((p) => (
                <div key={p.id} className="card flex flex-wrap items-center justify-between gap-3 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <Link
                        href={`/programme/${p.slug}`}
                        className="font-semibold hover:underline"
                      >
                        {p.title}
                      </Link>
                      <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[11px] text-encre-muted">
                        {p.visibility === "public" ? "Public" : "Brouillon privé"} · v{p.version}
                      </span>
                    </div>
                    <p className="mt-1 text-xs text-encre-muted">{p.resume}</p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Link href={`/programme/${p.slug}`} className="btn px-3 py-1 text-xs">
                      Lire
                    </Link>
                    {isMember && (
                      <Link href={`/editeur/${p.id}`} className="btn btn-primary px-3 py-1 text-xs">
                        Éditer
                      </Link>
                    )}
                  </div>
                </div>
              ))
            )}
          </section>

          <aside className="space-y-4">
            {isMember && (
              <div className="card p-5">
                <div className="label mb-2">Nouveau programme</div>
                <form action={createOrgProgramAction} className="space-y-2">
                  <input type="hidden" name="organizationId" value={org.id} />
                  <input
                    name="title"
                    required
                    className="field text-sm"
                    placeholder="Ex. Municipales 2026"
                  />
                  <button type="submit" className="btn btn-primary w-full text-sm">
                    + Créer dans l&apos;organisation
                  </button>
                </form>
              </div>
            )}

            {isMember && (
              <div className="card p-5">
                <div className="label mb-3">Membres ({memberUsers.length})</div>
                <ul className="space-y-2 text-sm">
                  {memberUsers.map((m) => (
                    <li key={m.userId} className="flex items-center justify-between gap-2">
                      <span className="truncate">{m.user?.name ?? m.userId}</span>
                      <span className="text-xs text-encre-muted">{m.role}</span>
                    </li>
                  ))}
                </ul>
              </div>
            )}
          </aside>
        </div>
      </main>
    </>
  );
}
