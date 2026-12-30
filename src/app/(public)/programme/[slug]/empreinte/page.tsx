import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import {
  EmpreinteBudgetVertClient,
  type CitizenEmpreinteDiffItem,
} from "@/components/EmpreinteBudgetVertClient";
import {
  MesureCompareClient,
  type CitizenForCompare,
  type MeasureForCompare,
} from "@/components/MesureCompareClient";
import { getStore } from "@/lib/db";
import { canEdit, requireProgramReadBySlug } from "@/lib/auth/guards";
import { canEditBudget } from "@/lib/permissions";
import { DEFAULT_MACRO } from "@/lib/chiffrage/macro";
import {
  budgetAnnualizedSignedEur,
  citizenBudgetToOverlayV2,
  computeEmpreinteV2,
  computeSimulationDiffV2,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";
import { flattenMeasures } from "@/lib/derived";
import type { Program } from "@/types";

export const dynamic = "force-dynamic";

export default async function EmpreintePage({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<{ draft?: string; preview?: string }>;
}) {
  const { slug } = await params;
  const { draft, preview } = await searchParams;
  const store = getStore();
  const { program, role, isPreviewMode } = await requireProgramReadBySlug(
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

  const citizenBudgets = await store.listCitizenBudgets(program.id);
  const macro = displayProgram.macroBudget ?? DEFAULT_MACRO;
  const macroV2 = macroLegacyToV2(macro);

  const officialInputs = programToCostingInputsV2(displayProgram);
  const officialEmpreinte = computeEmpreinteV2(officialInputs);

  const measureContexts = flattenMeasures(displayProgram);
  const contextById = new Map(measureContexts.map((mc) => [mc.measure.id, mc]));

  const citizenDiffs: CitizenEmpreinteDiffItem[] = citizenBudgets.map((cb) => {
    const overlay = citizenBudgetToOverlayV2(cb, macro.unite);
    const diff = computeSimulationDiffV2(officialInputs, overlay, macroV2);
    return {
      id: cb.id,
      title: cb.title,
      description: cb.description,
      diff,
    };
  });

  const measuresForCompare: MeasureForCompare[] = officialInputs.map((m) => {
    const mc = contextById.get(m.measureId);
    return {
      id: m.measureId,
      title: m.title,
      group: mc ? `${mc.bloc.title} › ${mc.chapter.title}` : m.blocTitle,
      budget: budgetAnnualizedSignedEur(m.budget),
      co2: m.ecologie.physical?.co2TonnesPerYear,
      sols: m.ecologie.physical?.solsHectares,
      eau: m.ecologie.physical?.eauMillionM3PerYear,
    };
  });

  const citizensForCompare: CitizenForCompare[] = citizenBudgets.map((cb) => {
    const overlay = citizenBudgetToOverlayV2(cb, macro.unite);
    const overrides: CitizenForCompare["overrides"] = {};
    for (const [mId, ov] of Object.entries(overlay.overrides)) {
      overrides[mId] = {
        budgetValue: ov.budget ? budgetAnnualizedSignedEur(ov.budget) : undefined,
        co2Value: ov.physical?.co2TonnesPerYear,
        solsValue: ov.physical?.solsHectares,
        eauValue: ov.physical?.eauMillionM3PerYear,
      };
    }
    return { id: cb.id, title: cb.title, overrides };
  });

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="empreinte"
        role={role}
        displayVersion={displayProgram.version}
        isViewingPublished={Boolean(publishedSnapshot)}
        wantsDraft={wantsDraft}
        isPreviewMode={isPreviewMode}
        previewToken={preview}
        draftSwitchBasePath={`/programme/${program.slug}/empreinte`}
      />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-5">
          <h1 className="text-lg font-semibold text-encre">
            Évaluation écologique — Budget Vert
          </h1>
          <p className="mt-0.5 text-xs text-encre-muted">
            6 axes environnementaux suivis séparément, sans compensation entre axes ni score unique.
          </p>
        </div>

        <EmpreinteBudgetVertClient
          slug={slug}
          officialMeasures={officialInputs}
          officialEmpreinte={officialEmpreinte}
          citizenDiffs={citizenDiffs}
        />

        {citizensForCompare.length > 0 && (
          <MesureCompareClient
            measures={measuresForCompare}
            citizens={citizensForCompare}
            defaultCapital="co2"
          />
        )}
      </main>
    </>
  );
}
