import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { DoubleChiffrage } from "@/components/DoubleChiffrage";
import { ProgramAuthorActions } from "@/components/ProgramAuthorActions";
import { ProgramBlocsView } from "@/components/ProgramBlocsView";
import { StarButton } from "@/components/StarButton";
import { ForkProgramButton } from "@/components/ForkProgramButton";
import { VerifBadge } from "@/components/ui";
import { getStore } from "@/lib/db";
import { canEdit, requireProgramReadBySlug } from "@/lib/auth/guards";
import { canEditBudget } from "@/lib/permissions";
import { flattenMeasures } from "@/lib/derived";
import {
  computeBudgetV2,
  computeEmpreinteV2,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";
import type { Program } from "@/types";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const program = await getStore().getProgramBySlug(slug);
  if (!program || program.visibility !== "public") {
    return { title: "Programme — Forgeons Demain" };
  }
  const description =
    program.resume ||
    program.avantPropos.slice(0, 180) ||
    "Programme politique collaboratif chiffré (Budget + Budget Vert).";
  return {
    title: `${program.title} — Forgeons Demain`,
    description,
    openGraph: {
      title: program.title,
      description,
      type: "article",
    },
  };
}

export default async function ProgramPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string; draft?: string }>;
}) {
  const { slug } = await params;
  const { preview, draft } = await searchParams;
  const store = getStore();
  const { program, role, userId, isPreviewMode } = await requireProgramReadBySlug(
    slug,
    preview,
  );

  const canSeeDraft = canEdit(role) || canEditBudget(role) || isPreviewMode;
  const wantsDraft = draft === "1" && canSeeDraft;

  const publishedSnapshot =
    !wantsDraft && program.publishedVersionId
      ? await store.getVersion(program.publishedVersionId)
      : null;

  const displayProgram: Program = publishedSnapshot
    ? {
        ...program,
        version: publishedSnapshot.version,
        blocs: publishedSnapshot.blocs,
        avantPropos: publishedSnapshot.avantPropos,
        macroBudget: publishedSnapshot.macroBudget ?? program.macroBudget,
      }
    : program;

  const measureIds = flattenMeasures(displayProgram).map((mc) => mc.measure.id);

  const [owner, starredProgramIds, starredMeasureIds, attestations] =
    await Promise.all([
      store.getUser(program.ownerId),
      userId
        ? store.listUserStarredIds(userId, "program", [program.id])
        : Promise.resolve([]),
      userId
        ? store.listUserStarredIds(userId, "measure", measureIds)
        : Promise.resolve([]),
      store.listAttestations(program.id),
    ]);

  const officialInputs = programToCostingInputsV2(displayProgram);
  const budgetV2 = computeBudgetV2(
    officialInputs,
    macroLegacyToV2(displayProgram.macroBudget),
  );
  const empreinteV2 = computeEmpreinteV2(officialInputs);

  const exportSuffix = preview
    ? `&preview=${encodeURIComponent(preview)}`
    : wantsDraft
      ? "&draft=1"
      : "";

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="programme"
        role={role}
        displayVersion={displayProgram.version}
        isViewingPublished={Boolean(publishedSnapshot)}
        wantsDraft={wantsDraft}
        isPreviewMode={isPreviewMode}
        previewToken={preview}
        draftSwitchBasePath={`/programme/${program.slug}`}
        actions={
          <>
            <StarButton
              slug={program.slug}
              targetType="program"
              targetId={program.id}
              initialCount={program.stars}
              initialStarred={starredProgramIds.includes(program.id)}
              label="Étoiler"
            />
            <ForkProgramButton sourceSlug={program.slug} forksCount={program.forks} />
            <Link
              href={`/programme/${program.slug}/proposer`}
              className="btn px-3 py-1.5 text-xs"
            >
              Proposer
            </Link>
            <ProgramAuthorActions programId={program.id} slug={program.slug} />
          </>
        }
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        {/* Avant-propos & métadonnées éditoriales sobres */}
        {(displayProgram.avantPropos || attestations.length > 0 || owner) && (
          <div className="mb-6 flex flex-wrap items-start justify-between gap-4 border-b border-trait pb-5">
            <div className="max-w-3xl space-y-2">
              {displayProgram.avantPropos && (
                <p className="text-sm leading-relaxed text-encre-soft">
                  {displayProgram.avantPropos}
                </p>
              )}
              <div className="flex flex-wrap items-center gap-2 text-xs text-encre-muted">
                {owner && (
                  <span className="inline-flex items-center gap-1.5">
                    <span>Par {owner.name}</span>
                    <VerifBadge badge={owner.badge} verified={owner.verified} />
                  </span>
                )}
                {program.forks > 0 && (
                  <>
                    <span>·</span>
                    <span>Forké {program.forks}×</span>
                  </>
                )}
                {attestations.length > 0 && (
                  <>
                    <span>·</span>
                    <Link
                      href={`/programme/${program.slug}/attestations`}
                      className="text-verifie hover:underline"
                    >
                      {attestations.length} attestation{attestations.length > 1 ? "s" : ""} d&apos;auditeurs
                    </Link>
                  </>
                )}
              </div>
            </div>
          </div>
        )}

        <ProgramBlocsView
          slug={program.slug}
          blocs={displayProgram.blocs}
          starredMeasureIds={starredMeasureIds}
          aside={
            <>
              <DoubleChiffrage
                slug={program.slug}
                budget={budgetV2}
                empreinte={empreinteV2}
              />
              <div className="card p-5">
                <div className="label">Exports ouverts</div>
                <p className="mt-1 text-xs text-encre-muted">
                  Réutilisez ce programme et son double chiffrage dans vos outils.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={`/api/programme/${program.slug}/export?format=md${exportSuffix}`}
                    className="btn px-3 py-1.5 text-xs"
                  >
                    Markdown (.md)
                  </a>
                  <a
                    href={`/api/programme/${program.slug}/export?format=json${exportSuffix}`}
                    className="btn px-3 py-1.5 text-xs"
                  >
                    JSON (.json)
                  </a>
                  <Link
                    href={`/programme/${program.slug}/imprimer${preview ? `?preview=${encodeURIComponent(preview)}` : wantsDraft ? "?draft=1" : ""}`}
                    className="btn px-3 py-1.5 text-xs"
                  >
                    Imprimer / PDF
                  </Link>
                </div>
              </div>
              {owner && (
                <div className="card p-5">
                  <div className="label">Auteur</div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-creme-200 text-sm font-medium text-encre-soft">
                      {owner.name.charAt(0).toUpperCase()}
                    </div>
                    <div>
                      <div className="text-sm font-medium">{owner.name}</div>
                      <VerifBadge badge={owner.badge} verified={owner.verified} />
                    </div>
                  </div>
                </div>
              )}
            </>
          }
        />
      </main>
    </>
  );
}
