import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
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
      <ProgramHeader
        program={program}
        active="attestations"
        role={role}
        previewToken={preview}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-5">
          <h1 className="text-lg font-semibold text-encre">
            Attestations d&apos;auditeurs
          </h1>
          <p className="mt-0.5 text-xs text-encre-muted">
            Avis sourcés sur le chiffrage budgétaire et écologique, indépendants des étoiles de popularité.
          </p>
        </div>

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
      </main>
    </>
  );
}
