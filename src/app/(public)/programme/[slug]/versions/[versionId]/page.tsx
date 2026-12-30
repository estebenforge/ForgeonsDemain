import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { diffBlocs, normalizeVersion } from "@/lib/diff";
import { VersionDiffView } from "@/components/VersionDiffView";
import { ProgramBlocsReadOnly } from "@/components/ProgramBlocsReadOnly";

export const dynamic = "force-dynamic";

export default async function VersionDetailPage({
  params,
}: {
  params: Promise<{ slug: string; versionId: string }>;
}) {
  const { slug, versionId } = await params;
  const store = getStore();
  const { program, role } = await requireProgramReadBySlug(slug);

  // Liste légère en RAM (évite de charger tous les gros snapshots d'un coup)
  const summaries = await store.listVersionSummaries(program.id);
  const versionIndex = summaries.findIndex((v) => v.id === versionId);
  if (versionIndex === -1) notFound();

  const prevSummary = summaries[versionIndex + 1] ?? null;
  const nextSummary = summaries[versionIndex - 1] ?? null;

  const [version, prev] = await Promise.all([
    store.getVersion(versionId),
    prevSummary ? store.getVersion(prevSummary.id) : Promise.resolve(null),
  ]);
  if (!version) notFound();

  const diffFromPrev = prev ? diffBlocs(prev.blocs, version.blocs) : null;
  const diffToDraft = diffBlocs(version.blocs, program.blocs);
  const hasDraftChanges =
    diffToDraft.stats.added + diffToDraft.stats.removed + diffToDraft.stats.modified > 0;
  const versionNum = normalizeVersion(version.version);

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="versions"
        role={role}
        subCrumb={{
          backHref: `/programme/${slug}/versions`,
          backLabel: "Versions",
          label: `v${versionNum}`,
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-3">
          <Link
            href={`/programme/${slug}/versions`}
            className="text-xs text-encre-muted hover:text-encre hover:underline"
          >
            ← Retour à l&apos;historique des versions
          </Link>
        </div>

        {/* En-tête version */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-2xl font-semibold">v{versionNum}</span>
              {versionIndex === 0 && (
                <span className="rounded-full border border-verifie/40 bg-verifie/10 px-2 py-0.5 text-xs text-verifie">
                  Dernière version enregistrée
                </span>
              )}
            </div>
            {version.message && (
              <p className="mt-1 text-sm text-encre-soft">{version.message}</p>
            )}
            <p className="mt-1 text-xs text-encre-ghost">
              {new Date(version.createdAt).toLocaleString("fr-FR")}
            </p>
          </div>

          <div className="flex items-center gap-2">
            {prevSummary && (
              <Link
                href={`/programme/${slug}/versions/${prevSummary.id}`}
                className="btn px-3 py-1.5 text-xs"
              >
                ← v{normalizeVersion(prevSummary.version)}
              </Link>
            )}
            {nextSummary && (
              <Link
                href={`/programme/${slug}/versions/${nextSummary.id}`}
                className="btn px-3 py-1.5 text-xs"
              >
                v{normalizeVersion(nextSummary.version)} →
              </Link>
            )}
          </div>
        </div>

        {hasDraftChanges && (
          <div className="mt-4 rounded-lg border border-or-border bg-or-bg/30 px-4 py-3 text-sm text-or">
            <b>Le brouillon actuel a divergé</b> —{" "}
            {diffToDraft.stats.added + diffToDraft.stats.removed + diffToDraft.stats.modified}{" "}
            modification
            {diffToDraft.stats.added + diffToDraft.stats.removed + diffToDraft.stats.modified > 1
              ? "s"
              : ""}{" "}
            depuis cette version.{" "}
            <Link
              href={`/programme/${slug}/versions?diff=draft`}
              className="underline hover:no-underline"
            >
              Voir les différences
            </Link>
          </div>
        )}

        <div className="mt-6 grid gap-8 lg:grid-cols-2">
          <section>
            <h2 className="section-title">
              {prev ? `Diff depuis v${normalizeVersion(prev.version)}` : "Version initiale"}
            </h2>
            <div className="mt-3">
              {diffFromPrev ? (
                <VersionDiffView diff={diffFromPrev} />
              ) : (
                <p className="text-sm text-encre-muted">
                  Pas de version précédente — premier instantané de ce programme.
                </p>
              )}
            </div>
          </section>

          <section>
            <h2 className="section-title">Programme à cette version</h2>
            <div className="mt-3">
              <ProgramBlocsReadOnly blocs={version.blocs} slug={slug} />
            </div>
          </section>
        </div>
      </main>
    </>
  );
}
