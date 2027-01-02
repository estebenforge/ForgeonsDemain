import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { getStore } from "@/lib/db";
import { canEdit, requireProgramReadBySlug } from "@/lib/auth/guards";
import { diffBlocs, normalizeVersion } from "@/lib/diff";
import { VersionDiffView } from "@/components/VersionDiffView";
import {
  ProgramVisibilityToggle,
  PublishVersionButton,
  VersionCompareSelector,
  type VersionOption,
} from "@/components/VersionCompareSelector";

export const dynamic = "force-dynamic";

// Page historique des versions d'un programme avec comparateur A ↔ B et publication.
export default async function VersionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ diff?: string; from?: string; to?: string; preview?: string }>;
}) {
  const { slug } = await params;
  const { diff: diffParam, from: fromParam, to: toParam, preview } = await searchParams;

  const store = getStore();
  const { program, role } = await requireProgramReadBySlug(slug, preview);
  // Liste légère des métadonnées (ne charge pas tous les gros snapshots JSON en RAM)
  const versions = await store.listVersionSummaries(program.id);
  const editorCanPublish = canEdit(role);
  const isOwner = role === "proprietaire";

  const options: VersionOption[] = [
    ...(editorCanPublish
      ? [{ id: "draft", label: `Brouillon éditeur (v${normalizeVersion(program.version)})` }]
      : []),
    ...versions.map((v) => ({
      id: v.id,
      label: `v${normalizeVersion(v.version)}${program.publishedVersionId === v.id ? " · publiée" : ""}${v.message ? ` — ${v.message.slice(0, 40)}` : ""}`,
    })),
  ];

  // Ne charger les snapshots complets QUE pour les versions réellement diffées
  // et appartenant strictement au programme courant (anti-IDOR).
  const allowedVersionIds = new Set(versions.map((v) => v.id));
  const neededIds = new Set<string>();
  if (versions[0]) neededIds.add(versions[0].id);
  if (fromParam && fromParam !== "draft" && allowedVersionIds.has(fromParam)) {
    neededIds.add(fromParam);
  }
  if (toParam && toParam !== "draft" && allowedVersionIds.has(toParam)) {
    neededIds.add(toParam);
  }
  if (diffParam && diffParam !== "draft") {
    const idx = versions.findIndex((v) => v.id === diffParam);
    if (idx >= 0) {
      neededIds.add(versions[idx].id);
      if (versions[idx + 1]) neededIds.add(versions[idx + 1].id);
    }
  }
  const loadedMap = new Map<string, import("@/types").ProgramVersion>();
  await Promise.all(
    [...neededIds].map(async (vid) => {
      const full = await store.getVersion(vid);
      if (full && full.programId === program.id) loadedMap.set(vid, full);
    }),
  );

  const resolveBlocs = (id: string) => {
    if (id === "draft") {
      if (!editorCanPublish) return null;
      return { label: "Brouillon éditeur", blocs: program.blocs };
    }
    const found = loadedMap.get(id);
    if (!found || found.programId !== program.id) return null;
    return { label: `v${normalizeVersion(found.version)}`, blocs: found.blocs };
  };

  const defaultFrom =
    versions[1]?.id ?? versions[0]?.id ?? (editorCanPublish ? "draft" : "");
  const defaultTo = versions[0]?.id ?? (editorCanPublish ? "draft" : "");
  const customCompare =
    fromParam && toParam && fromParam !== toParam
      ? (() => {
          const a = resolveBlocs(fromParam);
          const b = resolveBlocs(toParam);
          if (!a || !b) return null;
          return {
            fromLabel: a.label,
            toLabel: b.label,
            diff: diffBlocs(a.blocs, b.blocs),
          };
        })()
      : null;

  return (
    <>
      <SiteHeader />
      <ProgramHeader program={program} active="versions" role={role} />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-5">
          <h1 className="text-lg font-semibold text-encre">Historique des versions</h1>
          <p className="mt-0.5 text-xs text-encre-muted">
            Comparez deux révisions ou publiez une version figée au public.
          </p>
        </div>

        {isOwner && (
          <ProgramVisibilityToggle
            programId={program.id}
            slug={slug}
            visibility={program.visibility}
            hasPublishedVersion={Boolean(program.publishedVersionId)}
          />
        )}

        {/* Sélecteur comparateur A ↔ B */}
        {options.length >= 2 && (
          <div>
            <VersionCompareSelector
              slug={slug}
              options={options}
              initialFrom={fromParam ?? defaultFrom}
              initialTo={toParam ?? defaultTo}
            />
          </div>
        )}

        {/* Diff A ↔ B sélectionné */}
        {customCompare && (
          <div className="mt-4 card overflow-hidden border-encre">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-trait bg-creme-100 px-4 py-3">
              <div className="text-sm font-medium">
                Comparaison : <span className="font-mono">{customCompare.fromLabel}</span> →{" "}
                <span className="font-mono">{customCompare.toLabel}</span>
              </div>
              <Link
                href={`/programme/${slug}/versions`}
                className="text-xs text-encre-muted underline hover:text-encre"
              >
                Fermer la comparaison
              </Link>
            </div>
            <div className="p-4">
              <VersionDiffView diff={customCompare.diff} />
            </div>
          </div>
        )}

        {versions.length === 0 && (
          <div className="mt-8 card p-6 text-sm text-encre-muted">
            <p className="font-medium">Aucune version enregistrée pour le moment.</p>
            <p className="mt-1">
              Utilisez le bouton « Valider une version » dans l&apos;éditeur pour créer la
              première version figée du programme.
            </p>
          </div>
        )}

        {/* Brouillon vs dernière version — visible uniquement aux éditeurs autorisés */}
        {editorCanPublish && versions.length > 0 && loadedMap.get(versions[0].id) && (
          <div className="mt-6">
            <DraftVsLatest
              slug={slug}
              draftBlocs={program.blocs}
              latestVersion={loadedMap.get(versions[0].id)!}
              expanded={diffParam === "draft"}
            />
          </div>
        )}

        {/* Liste des versions */}
        <div className="mt-6 space-y-4">
          {versions.map((v, i) => {
            const prev = versions[i + 1];
            const isExpanded = diffParam === v.id;
            const fullCur = isExpanded ? loadedMap.get(v.id) : undefined;
            const fullPrev = isExpanded && prev ? loadedMap.get(prev.id) : undefined;
            const diff = fullCur && fullPrev ? diffBlocs(fullPrev.blocs, fullCur.blocs) : null;
            const isPublishedRef = program.publishedVersionId === v.id;

            return (
              <div
                key={v.id}
                className={`card overflow-hidden ${isPublishedRef ? "border-verifie/60" : ""}`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-lg font-semibold">
                        v{normalizeVersion(v.version)}
                      </span>
                      {isPublishedRef && (
                        <span className="rounded-full border border-verifie/40 bg-verifie/10 px-2 py-0.5 text-[10px] text-verifie">
                          Publiée au public
                        </span>
                      )}
                      {i === 0 && !isPublishedRef && (
                        <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[10px] text-encre-muted">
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
                  <div className="flex flex-wrap items-center gap-2">
                    {editorCanPublish && (
                      <PublishVersionButton
                        programId={program.id}
                        slug={slug}
                        versionId={v.id}
                        isCurrentPublished={isPublishedRef}
                        isPrivate={program.visibility === "prive"}
                        isOwner={isOwner}
                      />
                    )}
                    <Link
                      href={`/programme/${slug}/versions/${v.id}`}
                      className="btn px-3 py-1.5 text-xs"
                    >
                      Voir cette version
                    </Link>
                    {prev && (
                      <Link
                        href={`/programme/${slug}/versions?diff=${isExpanded ? "" : v.id}`}
                        className={`btn px-3 py-1.5 text-xs ${isExpanded ? "border-encre bg-encre text-creme-50" : ""}`}
                      >
                        {isExpanded ? "Masquer diff" : "Voir diff"}
                      </Link>
                    )}
                    {!prev && (
                      <span className="self-center text-xs text-encre-ghost">
                        Version initiale
                      </span>
                    )}
                  </div>
                </div>

                {diff && (
                  <div className="border-t border-trait px-4 py-2">
                    <DiffStatLine
                      diff={{
                        added: diff.stats.added,
                        removed: diff.stats.removed,
                        modified: diff.stats.modified,
                      }}
                    />
                  </div>
                )}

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
            <span className="text-xs text-encre-ghost">
              vs v{normalizeVersion(latestVersion.version)}
            </span>
          </div>
          {hasChanges ? (
            <p className="mt-0.5 text-xs text-or">
              {diff.stats.modified + diff.stats.added + diff.stats.removed} changement
              {diff.stats.modified + diff.stats.added + diff.stats.removed > 1 ? "s" : ""}{" "}
              depuis la dernière version
            </p>
          ) : (
            <p className="mt-0.5 text-xs text-verifie">
              ✓ Brouillon identique à la dernière version
            </p>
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
  if (diff.added > 0)
    parts.push({ n: diff.added, label: "ajoutée", color: "text-capital-biodiv" });
  if (diff.removed > 0)
    parts.push({ n: diff.removed, label: "supprimée", color: "text-conteste" });
  if (diff.modified > 0)
    parts.push({ n: diff.modified, label: "modifiée", color: "text-or" });
  if (parts.length === 0)
    return <span className="text-xs text-encre-ghost">Aucun changement de mesure</span>;

  return (
    <div className="flex flex-wrap gap-3">
      {parts.map(({ n, label, color }) => (
        <span key={label} className={`text-xs ${color}`}>
          {n} {label}
          {n > 1 ? "s" : ""}
        </span>
      ))}
    </div>
  );
}
