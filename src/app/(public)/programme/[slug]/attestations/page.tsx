import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import {
  AttestationsClient,
  type AuditableMeasureOption,
} from "@/components/AttestationsClient";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { flattenMeasures } from "@/lib/derived";
import type { AttestationTargetType } from "@/types";

export const dynamic = "force-dynamic";

export default async function AttestationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    preview?: string;
    targetType?: string;
    targetId?: string;
  }>;
}) {
  const { slug } = await params;
  const { preview, targetType, targetId } = await searchParams;
  const store = getStore();
  const { program, role, userId } = await requireProgramReadBySlug(slug, preview);

  const [attestations, user] = await Promise.all([
    store.listAttestations(program.id),
    userId ? store.getUser(userId) : Promise.resolve(null),
  ]);

  const canAudit = Boolean(
    userId &&
      (role === "auditeur" ||
        role === "proprietaire" ||
        role === "collaborateur" ||
        (user?.verified && (user.badge === "expert" || user.badge === "association"))),
  );

  const measures: AuditableMeasureOption[] = flattenMeasures(program).map((mc) => ({
    id: mc.measure.id,
    title: mc.measure.title,
    blocTitle: mc.bloc.title,
  }));

  const defaultTargetType: AttestationTargetType =
    targetType === "measure" ? "measure" : "program";

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">
              <Link href={`/programme/${slug}`} className="hover:underline">
                {program.title}
              </Link>{" "}
              / attestations
            </div>
            <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold">
              Attestations d&apos;auditeurs
              <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs font-normal text-encre-muted">
                distinctes des étoiles de popularité
              </span>
            </h1>
          </div>
          <Link href={`/programme/${slug}`} className="btn">
            ← Programme
          </Link>
        </div>

        <div className="mt-4 border-y border-trait py-3">
          <ProgramPagesNav slug={slug} active="attestations" />
        </div>

        <div className="mt-6">
          <AttestationsClient
            programId={program.id}
            slug={slug}
            currentUserId={userId}
            canAudit={canAudit}
            initialAttestations={attestations}
            measures={measures}
            defaultTargetType={defaultTargetType}
            defaultTargetId={targetId}
          />
        </div>
      </main>
    </>
  );
}
