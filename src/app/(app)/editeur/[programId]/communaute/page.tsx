import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { currentUserId, roleFor } from "@/lib/auth/guards";
import { CommunauteClient } from "@/components/CommunauteClient";
import type { MemberRow } from "@/components/CommunauteClient";
import { ROLE_LABELS, ROLE_RANK } from "@/lib/permissions";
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
  if (
    !myRole ||
    myRole === "contributeur" ||
    myRole === "auditeur" ||
    myRole === "referent"
  ) {
    redirect(`/programme/${program.slug}`);
  }

  const [memberships, blocReferents, invitationLinks] = await Promise.all([
    store.listMemberships(programId),
    store.listBlocReferents(programId),
    store.listProgramInvitationLinks(programId),
  ]);

  const memberRows: MemberRow[] = await Promise.all(
    memberships.map(async (m) => ({
      userId: m.userId,
      role: m.role,
      user: await store.getUser(m.userId),
    })),
  );

  memberRows.sort((a, b) => {
    const dr = (ROLE_RANK[a.role] ?? 9) - (ROLE_RANK[b.role] ?? 9);
    if (dr !== 0) return dr;
    return (a.user?.name ?? "").localeCompare(b.user?.name ?? "");
  });

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">
              <Link href={`/programme/${program.slug}`} className="hover:underline">
                {program.title}
              </Link>{" "}
              / communauté & gouvernance
            </div>
            <h1 className="mt-1 text-2xl font-semibold">
              Équipe, Commissions & Règles de vote
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-verifie/40 bg-verifie/10 px-3 py-1 text-sm text-verifie">
              {ROLE_LABELS[myRole]}
            </span>
            <Link href={`/editeur/${programId}`} className="btn px-3 py-1.5 text-xs">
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
