import type { Metadata } from "next";
import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import { DoubleChiffrage } from "@/components/DoubleChiffrage";
import { ProgramAuthorActions } from "@/components/ProgramAuthorActions";
import { ProgramBlocsView } from "@/components/ProgramBlocsView";
import { StarButton } from "@/components/StarButton";
import { ForkProgramButton } from "@/components/ForkProgramButton";
import { VerifBadge } from "@/components/ui";
import { getStore } from "@/lib/db";
import { canEdit, requireProgramReadBySlug } from "@/lib/auth/guards";
import { normalizeVersion } from "@/lib/diff";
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
  // Ne jamais révéler les métadonnées d'un programme privé dans les balises OG publiques
  if (!program || program.visibility !== "public") {
    return {
      title: "Programme — Forgeons Demain",
    };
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

// Écran 02 — Vue publique d'un programme (séparation stricte version publiée vs brouillon éditeur).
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

  const isEditor = canEdit(role);
  const wantsDraft = draft === "1" && (isEditor || isPreviewMode);

  // Séparation stricte brouillon vs dernière révision publiée :
  // Si une version publiée existe et qu'on ne demande pas explicitement le brouillon éditeur,
  // le public consulte la révision publiée figée.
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
      userId ? store.listUserStarredIds(userId, "program", [program.id]) : Promise.resolve([]),
      userId ? store.listUserStarredIds(userId, "measure", measureIds) : Promise.resolve([]),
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
      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* Bandeau prévisualisation sous embargo */}
        {isPreviewMode && (
          <div className="mb-5 rounded-card border border-or-border bg-or-bg/40 px-4 py-3 text-sm text-encre">
            <b>Prévisualisation privée (sous embargo)</b> — Ce programme n&apos;est pas encore
            public. Vous le consultez en lecture seule grâce à un lien temporaire.
          </div>
        )}

        {/* Bandeau de pilotage Brouillon vs Publié pour les éditeurs */}
        {isEditor && (
          <div className="mb-5 flex flex-wrap items-center justify-between gap-3 rounded-card border border-trait bg-creme-100 px-4 py-2.5 text-xs text-encre-soft">
            <div className="flex flex-wrap items-center gap-2">
              {program.publishedVersionId ? (
                <div className="inline-flex overflow-hidden rounded-full border border-trait bg-surface">
                  <Link
                    href={`/programme/${program.slug}`}
                    className={`px-3 py-1 font-medium ${
                      !wantsDraft ? "bg-encre text-creme-50" : "text-encre-soft hover:text-encre"
                    }`}
                  >
                    ◎ Publiée (v{normalizeVersion(publishedSnapshot?.version ?? program.version)})
                  </Link>
                  <Link
                    href={`/programme/${program.slug}?draft=1`}
                    className={`px-3 py-1 font-medium ${
                      wantsDraft ? "bg-encre text-creme-50" : "text-encre-soft hover:text-encre"
                    }`}
                  >
                    ✎ Brouillon (v{normalizeVersion(program.version)})
                  </Link>
                </div>
              ) : (
                <span className="rounded-full bg-creme-200 px-2.5 py-1 font-medium text-encre">
                  🔒 Brouillon privé · v{normalizeVersion(program.version)} (non publié)
                </span>
              )}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Link href={`/editeur/${program.id}`} className="btn btn-primary px-2.5 py-1 text-xs">
                ✎ Ouvrir l&apos;éditeur
              </Link>
              <Link href={`/editeur/${program.id}/communaute`} className="btn px-2.5 py-1 text-xs">
                👥 Équipe &amp; Blocs
              </Link>
              <Link href={`/programme/${program.slug}/versions`} className="btn px-2.5 py-1 text-xs">
                Versions &amp; Publier
              </Link>
            </div>
          </div>
        )}

        {/* En-tête programme */}
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              {owner && <VerifBadge badge={owner.badge} verified={owner.verified} />}
              <Link
                href={`/programme/${program.slug}/versions`}
                className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs text-encre-muted hover:border-encre-muted"
              >
                {program.visibility === "public" ? "Public" : "Privé"} · forké {program.forks}× ·
                v{normalizeVersion(displayProgram.version)}
                {publishedSnapshot ? " (publiée)" : ""}
              </Link>
              {attestations.length > 0 && (
                <Link
                  href={`/programme/${program.slug}/attestations`}
                  className="rounded-full border border-verifie/40 bg-verifie/10 px-2 py-0.5 text-xs text-verifie hover:underline"
                >
                  ✓ {attestations.length} attestation{attestations.length > 1 ? "s" : ""}
                </Link>
              )}
            </div>
            <h1 className="mt-2 text-3xl font-semibold">{displayProgram.title}</h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-encre-soft">
              {displayProgram.avantPropos}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <ProgramAuthorActions programId={program.id} slug={program.slug} />
            <Link href={`/programme/${program.slug}/proposer`} className="btn">
              ✎ Proposer une modification
            </Link>
            <StarButton
              slug={program.slug}
              targetType="program"
              targetId={program.id}
              initialCount={program.stars}
              initialStarred={starredProgramIds.includes(program.id)}
              label="Étoiler"
            />
            <ForkProgramButton sourceSlug={program.slug} forksCount={program.forks} />
            <Link href={`/programme/${program.slug}/simuler`} className="btn">
              ⊕ Chiffrer ce programme
            </Link>
            <Link
              href={`/programme/${program.slug}/imprimer${preview ? `?preview=${encodeURIComponent(preview)}` : wantsDraft ? "?draft=1" : ""}`}
              className="btn"
            >
              ⎙ PDF / Imprimer
            </Link>
          </div>
        </div>

        <ProgramBlocsView
          slug={program.slug}
          blocs={displayProgram.blocs}
          starredMeasureIds={starredMeasureIds}
          pagesNav={<ProgramPagesNav slug={program.slug} />}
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
                  Réutilisez ce programme et son double chiffrage v2 dans vos outils.
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <a
                    href={`/api/programme/${program.slug}/export?format=md${exportSuffix}`}
                    className="btn px-3 py-1.5 text-xs"
                  >
                    ↓ Markdown (.md)
                  </a>
                  <a
                    href={`/api/programme/${program.slug}/export?format=json${exportSuffix}`}
                    className="btn px-3 py-1.5 text-xs"
                  >
                    ↓ JSON (.json)
                  </a>
                  <Link
                    href={`/programme/${program.slug}/imprimer${preview ? `?preview=${encodeURIComponent(preview)}` : wantsDraft ? "?draft=1" : ""}`}
                    className="btn px-3 py-1.5 text-xs"
                  >
                    ⎙ PDF imprimable
                  </Link>
                </div>
              </div>
              {owner && (
                <div className="card p-5">
                  <div className="label">Auteur</div>
                  <div className="mt-2 flex items-center gap-3">
                    <div className="grid h-9 w-9 place-items-center rounded-full bg-creme-300 text-encre-faint">
                      {owner.name.charAt(0)}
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
