import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { diffBlocs } from "@/lib/diff";
import { VersionDiffView } from "@/components/VersionDiffView";

export const dynamic = "force-dynamic";

// Page historique des versions d'un programme.
// Chaque version commitée est listée avec son message, sa date, et les différences
// avec la version précédente (diff mesures). La version actuelle (brouillon) est
// comparée à la dernière version commitée.
export default async function VersionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ diff?: string }>;
}) {
  const { slug } = await params;
  const { diff: diffParam } = await searchParams;

  const store = getStore();
  const program = await store.getProgramBySlug(slug);
  if (!program) notFound();

  const versions = await store.listVersions(program.id);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-5xl px-6 py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <div className="label">
              <Link href={`/programme/${slug}`} className="hover:underline">
                {program.title}
              </Link>{" "}
              / versions
            </div>
            <h1 className="mt-1 text-2xl font-semibold">Historique des versions</h1>
          </div>
          <div className="flex items-center gap-2">
            <span className="rounded-full border border-encre bg-encre px-3 py-1 text-sm text-creme-50">
              v{program.version} · brouillon actuel
            </span>
            <Link href={`/programme/${slug}`} className="btn">
              ← Programme
            </Link>
          </div>
        </div>

        {versions.length === 0 && (
          <div className="mt-8 card p-6 text-sm text-encre-muted">
            <p className="font-medium">Aucune version commitée.</p>
            <p className="mt-1">
              Utilisez le bouton « Valider une version » dans l&apos;éditeur pour créer
              le premier snapshot du programme.
            </p>
          </div>
        )}

        {/* Brouillon vs dernière version */}
        {versions.length > 0 && (
          <div className="mt-6">
            <DraftVsLatest
              slug={slug}
              draftBlocs={program.blocs}
              latestVersion={versions[0]}
              expanded={diffParam === "draft"}
            />
          </div>
        )}

        {/* Liste des versions */}
        <div className="mt-6 space-y-4">
          {versions.map((v, i) => {
            const prev = versions[i + 1];
            const isExpanded = diffParam === v.id;
            const diff = prev ? diffBlocs(prev.blocs, v.blocs) : null;

            return (
              <div key={v.id} className="card overflow-hidden">
                {/* En-tête de version */}
                <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-lg font-semibold">v{v.version}</span>
                      {i === 0 && (
                        <span className="rounded-full border border-verifie/40 bg-verifie/10 px-2 py-0.5 text-[10px] text-verifie">
                          Dernière version
                        </span>
                      )}
                    </div>
                    {v.message && (
                      <p className="mt-1 text-sm text-encre-soft">{v.message}</p>
                    )}
                    <p className="mt-1 text-xs text-encre-ghost">
                      {new Date(v.createdAt).toLocaleString("fr-FR")}
                    </p>
                  </div>
                  <div className="flex gap-2">
                    <Link
                      href={`/programme/${slug}/versions/${v.id}`}
                      className="btn px-3 py-1.5 text-xs"
                    >
                      Voir cette version
                    </Link>
                    {diff && (
                      <Link
                        href={`/programme/${slug}/versions?diff=${isExpanded ? "" : v.id}`}
                        className={`btn px-3 py-1.5 text-xs ${isExpanded ? "border-encre bg-encre text-creme-50" : ""}`}
                      >
                        {isExpanded ? "Masquer diff" : "Voir diff"}
                        {!isExpanded && diff.stats.modified + diff.stats.added + diff.stats.removed > 0 && (
                          <span className="ml-1.5 rounded-full bg-encre-ghost/20 px-1.5 py-0.5 text-[10px]">
                            {diff.stats.added + diff.stats.removed + diff.stats.modified}
                          </span>
                        )}
                      </Link>
                    )}
                    {!prev && (
                      <span className="self-center text-xs text-encre-ghost">Version initiale</span>
                    )}
                  </div>
                </div>

                {/* Stats résumées */}
                {diff && (
                  <div className="border-t border-trait px-4 py-2">
                    <DiffStatLine diff={{ added: diff.stats.added, removed: diff.stats.removed, modified: diff.stats.modified }} />
                  </div>
                )}

                {/* Diff déplié */}
                {isExpanded && diff && (
                  <div className="border-t border-trait p-4">
                    <VersionDiffView diff={diff} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </main>
    </>
  );
}

function DraftVsLatest({
  slug,
  draftBlocs,
  latestVersion,
  expanded,
}: {
  slug: string;
  draftBlocs: import("@/types").Bloc[];
  latestVersion: import("@/types").ProgramVersion;
  expanded: boolean;
}) {
  const diff = diffBlocs(latestVersion.blocs, draftBlocs);
  const hasChanges = diff.stats.added + diff.stats.removed + diff.stats.modified > 0;

  return (
    <div className={`card overflow-hidden ${hasChanges ? "border-or-border" : ""}`}>
      <div className="flex flex-wrap items-center justify-between gap-3 p-4">
        <div>
          <div className="flex items-center gap-2">
            <span className="font-mono font-semibold">Brouillon actuel</span>
            <span className="text-xs text-encre-ghost">vs v{latestVersion.version}</span>
          </div>
          {hasChanges ? (
            <p className="mt-0.5 text-xs text-or">
              {diff.stats.modified + diff.stats.added + diff.stats.removed} changement
              {diff.stats.modified + diff.stats.added + diff.stats.removed > 1 ? "s" : ""} depuis la dernière version
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-verifie">✓ Brouillon identique à la dernière version</p>
          )}
        </div>
        {hasChanges && (
          <Link
            href={`/programme/${slug}/versions?diff=${expanded ? "" : "draft"}`}
            className={`btn px-3 py-1.5 text-xs ${expanded ? "border-encre bg-encre text-creme-50" : ""}`}
          >
            {expanded ? "Masquer" : "Voir les différences"}
          </Link>
        )}
      </div>
      {expanded && hasChanges && (
        <div className="border-t border-trait p-4">
          <VersionDiffView diff={diff} />
        </div>
      )}
    </div>
  );
}

function DiffStatLine({
  diff,
}: {
  diff: { added: number; removed: number; modified: number };
}) {
  const parts = [];
  if (diff.added > 0) parts.push({ n: diff.added, label: "ajoutée", color: "text-capital-biodiv" });
  if (diff.removed > 0) parts.push({ n: diff.removed, label: "supprimée", color: "text-conteste" });
  if (diff.modified > 0) parts.push({ n: diff.modified, label: "modifiée", color: "text-or" });
  if (parts.length === 0) return <span className="text-xs text-encre-ghost">Aucun changement de mesure</span>;

  return (
    <div className="flex flex-wrap gap-3">
      {parts.map(({ n, label, color }) => (
        <span key={label} className={`text-xs ${color}`}>
          {n} {label}{n > 1 ? "s" : ""}
        </span>
      ))}
    </div>
  );
}
