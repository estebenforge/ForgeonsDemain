import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { currentUserId, roleFor } from "@/lib/auth/guards";
import { CommunauteClient } from "@/components/CommunauteClient";
import type { MemberRow } from "@/components/CommunauteClient";
import { ROLE_LABELS } from "@/lib/permissions";

export const dynamic = "force-dynamic";

export default async function CommunautePage({
  params,
}: {
  params: Promise<{ programId: string }>;
}) {
  const { programId } = await params;
  const myUserId = await currentUserId();
  if (!myUserId) redirect("/connexion");

  const store = getStore();
  const program = await store.getProgramById(programId);
  if (!program) notFound();

  const myRole = await roleFor(programId);
  // Contributeurs et auditeurs n'ont pas accès à cette page de gestion.
  if (
    !myRole ||
    myRole === "contributeur" ||
    myRole === "auditeur"
  ) {
    redirect(`/programme/${program.slug}`);
  }

  const memberships = await store.listMemberships(programId);
  const memberRows: MemberRow[] = await Promise.all(
    memberships.map(async (m) => ({
      userId: m.userId,
      role: m.role,
      user: await store.getUser(m.userId),
    })),
  );

  // Tri : propriétaire en premier, puis par rang décroissant, puis alphabétique.
  const RANK: Record<string, number> = {
    proprietaire: 0,
    collaborateur: 1,
    moderateur: 2,
    contributeur: 3,
    auditeur: 4,
  };
  memberRows.sort((a, b) => {
    const dr = (RANK[a.role] ?? 9) - (RANK[b.role] ?? 9);
    if (dr !== 0) return dr;
    return (a.user?.name ?? "").localeCompare(b.user?.name ?? "");
  });

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">
              <Link href={`/programme/${program.slug}`} className="hover:underline">
                {program.title}
              </Link>{" "}
              / communauté
            </div>
            <h1 className="mt-1 text-2xl font-semibold">Gérer la communauté</h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-verifie/40 bg-verifie/10 px-3 py-1 text-sm text-verifie">
              {ROLE_LABELS[myRole]}
            </span>
            <Link
              href={`/editeur/${programId}`}
              className="btn px-3 py-1.5 text-xs"
            >
              ← Éditeur
            </Link>
          </div>
        </div>

        <div className="mt-6">
          <CommunauteClient
            programId={programId}
            slug={program.slug}
            myRole={myRole}
            myUserId={myUserId}
            initialMembers={memberRows}
          />
        </div>
      </main>
    </>
  );
}
