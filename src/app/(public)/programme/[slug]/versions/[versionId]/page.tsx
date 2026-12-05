import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { diffBlocs } from "@/lib/diff";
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
  const { program } = await requireProgramReadBySlug(slug);

  const versions = await store.listVersions(program.id);
  const versionIndex = versions.findIndex((v) => v.id === versionId);
  if (versionIndex === -1) notFound();

  const version = versions[versionIndex];
  const prev = versions[versionIndex + 1] ?? null;
  const next = versions[versionIndex - 1] ?? null;

  const diffFromPrev = prev ? diffBlocs(prev.blocs, version.blocs) : null;
  const diffToDraft = diffBlocs(version.blocs, program.blocs);
  const hasDraftChanges =
    diffToDraft.stats.added + diffToDraft.stats.removed + diffToDraft.stats.modified > 0;

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        {/* Fil d'Ariane */}
        <div className="label">
          <Link href={`/programme/${slug}`} className="hover:underline">
            {program.title}
          </Link>{" "}
          /{" "}
          <Link href={`/programme/${slug}/versions`} className="hover:underline">
            versions
          </Link>{" "}
          / v{version.version}
        </div>

        {/* En-tête version */}
        <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-2xl font-semibold">v{version.version}</span>
              {versionIndex === 0 && (
                <span className="rounded-full border border-verifie/40 bg-verifie/10 px-2 py-1 text-xs text-verifie">
                  Dernière version commitée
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

          {/* Navigation entre versions */}
          <div className="flex items-center gap-2">
            {prev && (
              <Link
                href={`/programme/${slug}/versions/${prev.id}`}
                className="btn px-3 py-1.5 text-xs"
                title={`← v${prev.version}`}
              >
                ← v{prev.version}
              </Link>
            )}
            {next && (
              <Link
                href={`/programme/${slug}/versions/${next.id}`}
                className="btn px-3 py-1.5 text-xs"
                title={`v${next.version} →`}
              >
                v{next.version} →
              </Link>
            )}
            <Link href={`/programme/${slug}/versions`} className="btn px-3 py-1.5 text-xs">
              Historique
            </Link>
          </div>
        </div>

        {/* Alerte si le brouillon a divergé de cette version */}
        {hasDraftChanges && (
          <div className="mt-4 rounded-lg border border-or-border bg-or-bg/30 px-4 py-3 text-sm text-or">
            <b>Le brouillon actuel a divergé</b> — {diffToDraft.stats.added + diffToDraft.stats.removed + diffToDraft.stats.modified} modification
            {diffToDraft.stats.added + diffToDraft.stats.removed + diffToDraft.stats.modified > 1 ? "s" : ""} depuis cette version.{" "}
            <Link href={`/programme/${slug}/versions?diff=draft`} className="underline hover:no-underline">
              Voir les différences
            </Link>
          </div>
        )}

        <div className="mt-8 grid gap-8 lg:grid-cols-2">
          {/* Diff depuis la version précédente */}
          <section>
            <h2 className="section-title">
              {prev ? `Diff depuis v${prev.version}` : "Version initiale"}
            </h2>
            <div className="mt-3">
              {diffFromPrev ? (
                <VersionDiffView diff={diffFromPrev} />
              ) : (
                <p className="text-sm text-encre-muted">
                  Pas de version précédente — c&apos;est le premier snapshot de ce programme.
                </p>
              )}
            </div>
          </section>

          {/* Aperçu du contenu à cette version */}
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
