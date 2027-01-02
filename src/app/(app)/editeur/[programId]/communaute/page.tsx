import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { getStore } from "@/lib/db";
import { currentUserId, roleFor } from "@/lib/auth/guards";
import { CommunauteClient } from "@/components/CommunauteClient";
import type { MemberRow } from "@/components/CommunauteClient";
import { ROLE_RANK } from "@/lib/permissions";
import { DEFAULT_GOVERNANCE } from "@/lib/votes";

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
  if (program.visibility === "prive" && !myRole) {
    notFound();
  }
  if (
    myRole !== "proprietaire" &&
    myRole !== "collaborateur" &&
    myRole !== "moderateur"
  ) {
    redirect(`/programme/${program.slug}`);
  }

  const [memberships, blocReferents, invitationLinks] = await Promise.all([
    store.listMemberships(programId),
    store.listBlocReferents(programId),
    store.listProgramInvitationLinks(programId),
  ]);

  const memberRows: MemberRow[] = await Promise.all(
    memberships.map(async (m) => {
      const u = await store.getUser(m.userId);
      if (!u) return { userId: m.userId, role: m.role, user: null };
      const { email: _redacted, ...safeUser } = u;
      void _redacted;
      return {
        userId: m.userId,
        role: m.role,
        user: safeUser,
      };
    }),
  );

  memberRows.sort((a, b) => {
    const dr = (ROLE_RANK[a.role] ?? 9) - (ROLE_RANK[b.role] ?? 9);
    if (dr !== 0) return dr;
    return (a.user?.name ?? "").localeCompare(b.user?.name ?? "");
  });

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="communaute"
        role={myRole}
        subCrumb={{ label: "Équipe & gouvernance" }}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="max-w-4xl">
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
            <div>
              <h1 className="text-lg font-semibold text-encre">
                Équipe, commissions &amp; règles de vote
              </h1>
              <p className="mt-0.5 text-xs text-encre-muted">
                Attribuez des rôles (collaborateur, gestionnaire budget, référent de bloc, modérateur…) et gérez les invitations.
              </p>
            </div>
            <Link href={`/editeur/${programId}`} className="btn px-3 py-1.5 text-xs">
              ← Retour à l&apos;éditeur
            </Link>
          </div>

          <CommunauteClient
            programId={programId}
            slug={program.slug}
            myRole={myRole}
            myUserId={myUserId}
            initialMembers={memberRows}
            blocs={program.blocs.map((b) => ({ id: b.id, title: b.title }))}
            initialBlocReferents={blocReferents}
            initialLinks={invitationLinks}
            initialGovernance={program.governance ?? DEFAULT_GOVERNANCE}
          />
        </div>
      </main>
    </>
  );
}
