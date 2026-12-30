import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import {
  ProposerForm,
  type ChapterLite,
  type IntentionLite,
  type MeasureLite,
} from "@/components/ProposerForm";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { flattenMeasures } from "@/lib/derived";
import type { PropositionKind } from "@/types";

export const dynamic = "force-dynamic";

const VALID_KINDS: PropositionKind[] = [
  "nouvelle-mesure",
  "modifier-mesure",
  "nouvelle-intention",
  "modifier-sens",
];

// Écran 06b — Proposer / ajouter une mesure, pas seulement modifier.
export default async function ProposerPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{
    kind?: string;
    measureId?: string;
    intentionId?: string;
    fromThreadId?: string;
  }>;
}) {
  const { slug } = await params;
  const sp = await searchParams;
  const { program, role, userId: uid } = await requireProgramReadBySlug(slug);

  // « Tout le monde peut proposer » — mais il faut être connecté.
  if (!uid) redirect(`/connexion?next=/programme/${slug}/proposer`);

  const flat = flattenMeasures(program);
  const measures: MeasureLite[] = flat.map((mc) => ({
    id: mc.measure.id,
    title: mc.measure.title,
    body: mc.measure.body,
    costing: mc.measure.costing,
    intentionTitle: mc.intention.title,
  }));
  const intentions: IntentionLite[] = [];
  const chapters: ChapterLite[] = [];
  for (const bloc of program.blocs) {
    for (const chapter of bloc.chapters) {
      chapters.push({ id: chapter.id, title: chapter.title, blocTitle: bloc.title });
      for (const intention of chapter.intentions) {
        intentions.push({ id: intention.id, title: intention.title, chapterTitle: chapter.title });
      }
    }
  }

  const kind = (VALID_KINDS.includes(sp.kind as PropositionKind)
    ? sp.kind
    : "nouvelle-mesure") as PropositionKind;

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="propositions"
        role={role}
        subCrumb={{
          backHref: `/programme/${slug}/propositions`,
          backLabel: "Propositions",
          label: "Nouvelle proposition",
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="max-w-3xl">
          <Link
            href={`/programme/${slug}/propositions`}
            className="text-xs text-encre-muted hover:text-encre hover:underline"
          >
            ← Retour aux propositions
          </Link>
          <h1 className="mt-2 text-2xl font-semibold">Proposer une modification</h1>
          <p className="mt-1 text-sm text-encre-muted">
            Votre proposition part à l&apos;état « Proposée ». Le propriétaire décide de
            l&apos;intégrer ou non — aucune fusion automatique.
          </p>

          <div className="mt-6">
            <ProposerForm
              programId={program.id}
              slug={program.slug}
              measures={measures}
              intentions={intentions}
              chapters={chapters}
              initial={{
                kind,
                measureId: sp.measureId,
                intentionId: sp.intentionId,
                fromThreadId: sp.fromThreadId,
              }}
            />
          </div>
        </div>
      </main>
    </>
  );
}
