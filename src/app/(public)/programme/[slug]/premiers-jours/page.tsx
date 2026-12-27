import Link from "next/link";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramPagesNav } from "@/components/ProgramPagesNav";
import {
  PremiersJoursEditorClient,
  type MeasurePickerOption,
  type PremiersJoursDraftItem,
} from "@/components/PremiersJoursEditorClient";
import { canEdit, requireProgramReadBySlug } from "@/lib/auth/guards";
import { flattenMeasures } from "@/lib/derived";
import { programToCostingInputsV2 } from "@/lib/chiffrage/v2";
import type { PremiersJoursPhase } from "@/types";

export const dynamic = "force-dynamic";

const PHASE_KEYS: PremiersJoursPhase[] = ["jour-1", "semaine-1", "cent-jours"];

// Écran 07 — Premiers jours de mandat / séquence éditable par référence measureId.
export default async function PremiersJoursPage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ preview?: string }>;
}) {
  const { slug } = await params;
  const { preview } = await searchParams;
  const { program, role } = await requireProgramReadBySlug(slug, preview);

  const flattened = flattenMeasures(program);
  const allMeasures: MeasurePickerOption[] = flattened.map((mc) => ({
    id: mc.measure.id,
    title: mc.measure.title,
    blocTitle: mc.bloc.title,
    isKey: mc.isKey,
  }));

  const costingInputs = programToCostingInputsV2(program);

  // Résoudre les items existants (avec correspondance automatique par titre si ancien seed sans measureId)
  const byTitleLower = new Map(
    flattened.map((mc) => [mc.measure.title.trim().toLowerCase(), mc]),
  );

  const initialItems: PremiersJoursDraftItem[] = [];
  if (program.premiersJours) {
    for (const phase of PHASE_KEYS) {
      for (const item of program.premiersJours.phases[phase] ?? []) {
        const matched =
          item.measureId
            ? flattened.find((mc) => mc.measure.id === item.measureId)
            : byTitleLower.get(item.label.trim().toLowerCase());
        initialItems.push({
          measureId: matched?.measure.id ?? item.measureId,
          label: matched?.measure.title ?? item.label,
          blocLabel: matched?.bloc.title ?? item.blocLabel,
          isKey: matched?.isKey ?? item.isKey,
          phase,
          vehicule: item.vehicule,
        });
      }
    }
  }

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
              / premiers-jours
            </div>
            <h1 className="mt-1 flex flex-wrap items-center gap-3 text-2xl font-semibold">
              Premiers jours de mandat
              <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-xs font-normal text-encre-muted">
                vue dérivée par référence · chiffrage v2 en direct
              </span>
            </h1>
            <p className="mt-1 text-sm text-encre-muted">
              Un ordonnancement de mesures existantes du programme — pas de nouveau contenu.
            </p>
          </div>
          <Link href={`/programme/${slug}`} className="btn">
            ← Programme
          </Link>
        </div>

        <div className="mt-4">
          <ProgramPagesNav slug={slug} active="premiers-jours" />
        </div>

        <div className="mt-6">
          <PremiersJoursEditorClient
            programId={program.id}
            slug={slug}
            canEdit={canEdit(role)}
            initialItems={initialItems}
            allMeasures={allMeasures}
            costingInputs={costingInputs}
          />
        </div>
      </main>
    </>
  );
}
