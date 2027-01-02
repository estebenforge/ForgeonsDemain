"use client";

import Link from "next/link";
import { useMemo, useState, useTransition } from "react";
import type {
  Bloc,
  IndicativeCosting,
  Intention,
  Measure,
  MeasureStatus,
  Program,
  Provenance,
  Role,
  SmartObjective,
  Source,
} from "@/types";
import {
  addChapterTree,
  addIntentionTree,
  addMeasureTree,
  applyBlocPatch,
  applyChapterPatch,
  applyIntentionPatch,
  applyMeasurePatch,
  chainIds,
  clearProvenanceOn,
  detachAncestors,
  insertBloc,
  removeNode,
} from "@/lib/db/tree-ops";
import type {
  BlocPatch,
  ChapterPatch,
  IntentionPatch,
  MeasurePatch,
} from "@/lib/db/tree-ops";
import type {
  MeasureBudgetV2,
  MeasureEcologyV2,
} from "@/lib/chiffrage/v2";
import { newBloc, newChapter, newIntention, newMeasure } from "@/lib/factories";
import { ROLE_LABELS } from "@/lib/permissions";
import { normalizeVersion } from "@/lib/diff";
import { IndicatifTag } from "@/components/ui";
import {
  addBlocAction,
  addChapterAction,
  addIntentionAction,
  addMeasureAction,
  replaceBlocsAction,
  saveAvantProposAction,
  saveBlocAction,
  saveChapterAction,
  saveIntentionAction,
  saveMeasureAction,
  saveProgramAction,
} from "@/app/(app)/editeur/[programId]/actions";
import { ProgramTree } from "./ProgramTree";
import { MeasureEditor } from "./MeasureEditor";
import { IntentionEditor } from "./IntentionEditor";
import { NodeTitleEditor } from "./NodeTitleEditor";
import { ProgramSettingsEditor } from "./ProgramSettingsEditor";
import { VersionCommitPanel } from "@/components/VersionCommitPanel";

export type Selection =
  | { kind: "measure"; id: string }
  | { kind: "intention"; id: string }
  | { kind: "chapter"; id: string }
  | { kind: "bloc"; id: string }
  | { kind: "avant-propos" }
  | { kind: "programme" };

type SaveState = "idle" | "saving" | "saved";

// Éditeur MVP : arborescence à gauche, édition à droite. Modifications tenues en
// état local (optimiste) PUIS persistées via des Server Actions. Le double
// chiffrage indicatif reste séparé (€ + 4 capitaux), jamais additionné.
export function Editor({
  program,
  soldeLabel,
  nbCapitaux,
  role,
  scopedBlocIds = [],
}: {
  program: Program;
  soldeLabel: string;
  nbCapitaux: number;
  role: Role;
  scopedBlocIds?: string[];
}) {
  const [prog, setProg] = useState<Program>(program);
  const [visibility, setVisibility] = useState(program.visibility);
  // Sélection initiale : l'avant-propos existe toujours (y compris pour un
  // programme vide qu'on vient de créer).
  const [selection, setSelection] = useState<Selection>({ kind: "avant-propos" });
  const [saveState, setSaveState] = useState<SaveState>("idle");
  const [saveError, setSaveError] = useState<string | null>(null);
  const [showCommit, setShowCommit] = useState(false);
  const [, startTransition] = useTransition();

  const progressStats = useMemo(() => {
    const counts: Record<MeasureStatus, number> = {
      idee: 0,
      redaction: 0,
      a_chiffrer: 0,
      relecture: 0,
      validee: 0,
    };
    let total = 0;
    for (const b of prog.blocs) {
      for (const c of b.chapters) {
        for (const it of c.intentions) {
          for (const m of it.measures) {
            total++;
            counts[m.status ?? "idee"]++;
          }
        }
      }
    }
    return { total, counts };
  }, [prog.blocs]);

  const allMeasures = useMemo(
    () =>
      prog.blocs.flatMap((b) =>
        b.chapters.flatMap((c) =>
          c.intentions.flatMap((it) =>
            it.measures.map((m) => ({ id: m.id, title: m.title, blocTitle: b.title })),
          ),
        ),
      ),
    [prog.blocs],
  );

  const found = useMemo(() => findNode(prog, selection), [prog, selection]);
  const ctx = useMemo(() => contextIds(prog, selection), [prog, selection]);

  const base = { programId: prog.id, slug: prog.slug };

  function flash() {
    setSaveState("saved");
    setTimeout(() => setSaveState("idle"), 2000);
  }
  function persist(run: () => Promise<unknown>) {
    setSaveState("saving");
    setSaveError(null);
    startTransition(async () => {
      try {
        await run();
        flash();
      } catch (err) {
        setSaveState("idle");
        setSaveError(
          err instanceof Error
            ? err.message
            : "Erreur lors de l'enregistrement. Vérifiez vos droits ou votre saisie.",
        );
      }
    });
  }

  // Périmètre d'édition réel pour le rôle `referent` (évite les erreurs sur un bloc hors commission)
  const isOutOfReferentScope = useMemo(() => {
    if (role !== "referent") return false;
    if (selection.kind === "avant-propos" || selection.kind === "programme") return true;
    const activeBlocId = ctx.blocId;
    return !activeBlocId || !scopedBlocIds.includes(activeBlocId);
  }, [role, selection.kind, ctx.blocId, scopedBlocIds]);

  // ── Éditions ───────────────────────────────────────────────────────────────
  function updateMeasureLocal(id: string, patch: MeasurePatch) {
    setProg((p) => ({ ...p, blocs: applyMeasurePatch(p.blocs, id, patch) }));
  }
  function updateIntentionLocal(id: string, patch: IntentionPatch) {
    setProg((p) => ({ ...p, blocs: applyIntentionPatch(p.blocs, id, patch) }));
  }
  function persistMeasure(
    id: string,
    input: {
      title: string;
      body: string;
      status: MeasureStatus;
      costing: IndicativeCosting;
      budgetV2: MeasureBudgetV2;
      ecologieV2: MeasureEcologyV2;
      smart: SmartObjective | null;
      detach: boolean;
      sources: Source[];
    },
  ) {
    const localPatch: MeasurePatch = {
      title: input.title,
      body: input.body,
      status: input.status,
      costing: input.costing,
      budgetV2: input.budgetV2,
      ecologieV2: input.ecologieV2,
      smart: input.smart ?? undefined,
      sources: input.sources,
      ...(input.detach ? { copiedFrom: undefined } : {}),
    };
    updateMeasureLocal(id, localPatch);
    if (input.detach) setProg((p) => ({ ...p, blocs: detachAncestors(p.blocs, id) }));
    persist(() =>
      saveMeasureAction({
        ...base,
        measureId: id,
        title: input.title,
        body: input.body,
        status: input.status,
        costing: input.costing,
        budgetV2: input.budgetV2,
        ecologieV2: input.ecologieV2,
        smart: input.smart,
        detach: input.detach,
        sources: input.sources,
      }),
    );
  }
  function persistIntention(id: string, patch: IntentionPatch) {
    persist(() => saveIntentionAction({ ...base, intentionId: id, patch }));
  }
  function saveBloc(id: string, patch: BlocPatch) {
    setProg((p) => ({ ...p, blocs: applyBlocPatch(p.blocs, id, patch) }));
    persist(() => saveBlocAction({ ...base, blocId: id, patch }));
  }
  function saveChapter(id: string, patch: ChapterPatch) {
    setProg((p) => ({ ...p, blocs: applyChapterPatch(p.blocs, id, patch) }));
    persist(() => saveChapterAction({ ...base, chapterId: id, patch }));
  }
  function saveAvantPropos(text: string) {
    setProg((p) => ({ ...p, avantPropos: text }));
    persist(() => saveAvantProposAction({ ...base, avantPropos: text }));
  }
  function saveProgram(patch: { title?: string; resume?: string; visibility?: typeof visibility }) {
    setProg((p) => ({ ...p, ...patch }));
    if (patch.visibility) setVisibility(patch.visibility);
    persist(() => saveProgramAction({ ...base, patch }));
  }

  function setKeyMeasure(intentionId: string, measureId: string) {
    const keyMeasureId = measureId || null;
    updateIntentionLocal(intentionId, { keyMeasureId });
    persist(() => saveIntentionAction({ ...base, intentionId, patch: { keyMeasureId } }));
  }

  // Réordonnancement / déplacement (glisser-déposer) : on remplace l'arbre complet.
  function reorder(blocs: Bloc[]) {
    setProg((p) => ({ ...p, blocs }));
    persist(() => replaceBlocsAction({ ...base, blocs }));
  }

  // Suppression d'un nœud (et de son sous-arbre). Le conteneur d'où il est retiré
  // et ses ancêtres perdent la mention « piochée dans » (composition modifiée).
  function deleteNode(id: string) {
    const ancestors = chainIds(prog.blocs, id).slice(1); // parent → bloc
    const blocs = clearProvenanceOn(removeNode(prog.blocs, id), ancestors);
    setProg((p) => ({ ...p, blocs }));
    setSelection({ kind: "avant-propos" });
    persist(() => replaceBlocsAction({ ...base, blocs }));
  }

  // ── Ajouts ──────────────────────────────────────────────────────────────────
  function addBloc() {
    const bloc = newBloc();
    setProg((p) => ({ ...p, blocs: insertBloc(p.blocs, bloc) }));
    setSelection({ kind: "bloc", id: bloc.id });
    persist(() => addBlocAction({ ...base, bloc }));
  }
  function addChapter() {
    if (!ctx.blocId) return;
    const chapter = newChapter();
    const blocId = ctx.blocId;
    setProg((p) => ({ ...p, blocs: addChapterTree(p.blocs, blocId, chapter) }));
    setSelection({ kind: "chapter", id: chapter.id });
    persist(() => addChapterAction({ ...base, blocId, chapter }));
  }
  function addIntention() {
    if (!ctx.chapterId) return;
    const intention = newIntention();
    const chapterId = ctx.chapterId;
    setProg((p) => ({ ...p, blocs: addIntentionTree(p.blocs, chapterId, intention) }));
    setSelection({ kind: "intention", id: intention.id });
    persist(() => addIntentionAction({ ...base, chapterId, intention }));
  }
  function addMeasure() {
    if (!ctx.intentionId) return;
    const measure = newMeasure();
    const intentionId = ctx.intentionId;
    setProg((p) => ({ ...p, blocs: addMeasureTree(p.blocs, intentionId, measure) }));
    setSelection({ kind: "measure", id: measure.id });
    persist(() => addMeasureAction({ ...base, intentionId, measure }));
  }

  const saveBadge =
    saveState === "saving" ? "Enregistrement…" : saveState === "saved" ? "✓ Enregistré" : "";
  const saving = saveState === "saving";

  const addButtons: { label: string; onClick: () => void; disabled: boolean }[] = [
    { label: "+ Bloc", onClick: addBloc, disabled: false },
    { label: "+ Chapitre", onClick: addChapter, disabled: !ctx.blocId },
    { label: "+ Intention", onClick: addIntention, disabled: !ctx.chapterId },
    { label: "+ Mesure", onClick: addMeasure, disabled: !ctx.intentionId },
  ];

  return (
    <div className="min-h-screen">
      <div className="border-b border-trait bg-surface">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-5 py-3">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs text-encre-muted">
              <Link href={`/programme/${prog.slug}?draft=1`} className="hover:text-encre hover:underline">
                ← Retour au programme
              </Link>
              <span>·</span>
              <span
                className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
                  visibility === "prive"
                    ? "bg-creme-200 text-encre-soft"
                    : "bg-verifie/15 text-verifie"
                }`}
              >
                {visibility === "prive" ? "Brouillon privé" : "Public"}
              </span>
              <span className="rounded-full border border-trait px-2 py-0.5 font-mono text-[11px] text-encre">
                v{normalizeVersion(prog.version)}
              </span>
              {prog.publishedVersionId && (
                <Link
                  href={`/programme/${prog.slug}`}
                  className="rounded-full border border-verifie/40 bg-verifie/10 px-2 py-0.5 text-[11px] text-verifie hover:underline"
                >
                  Version publiée
                </Link>
              )}
              {saveBadge && (
                <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[11px] text-encre-muted">
                  {saveBadge}
                </span>
              )}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-2">
              <button
                onClick={() => setSelection({ kind: "programme" })}
                className="text-left text-base font-semibold hover:underline"
                title="Réglages du programme (renommer, visibilité, gouvernance)"
              >
                {prog.title}
              </button>
              <Link
                href={`/programme/${prog.slug}/versions`}
                className="text-xs text-encre-muted hover:text-encre hover:underline"
              >
                Versions →
              </Link>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              onClick={() => setShowCommit((v) => !v)}
              className={`btn px-3 py-1.5 text-xs font-medium ${showCommit ? "border-encre bg-encre text-creme-50" : "btn-primary"}`}
              title="Enregistrer une révision figée du brouillon"
            >
              Valider une version
            </button>
            <Link
              href={`/programme/${prog.slug}/budget?draft=1`}
              className="btn px-2.5 py-1.5 text-xs"
            >
              Budget · <b>{soldeLabel}</b>
            </Link>
            <Link
              href={`/programme/${prog.slug}/empreinte?draft=1`}
              className="btn px-2.5 py-1.5 text-xs"
            >
              Écologie · <b>{nbCapitaux} axes</b>
            </Link>
            {(role === "proprietaire" || role === "collaborateur" || role === "moderateur") && (
              <Link href={`/editeur/${prog.id}/communaute`} className="btn px-2.5 py-1.5 text-xs">
                Équipe &amp; rôles
              </Link>
            )}
            <span className="hidden rounded-full border border-trait bg-creme-100 px-2.5 py-1 text-[11px] text-encre-muted sm:inline">
              {ROLE_LABELS[role]}
            </span>
          </div>
        </div>
      </div>

      {saveError && (
        <div className="border-b border-conteste/40 bg-conteste/10 px-5 py-2.5 text-xs text-conteste">
          <div className="mx-auto flex max-w-7xl items-center justify-between gap-3">
            <span>
              <b>Enregistrement impossible :</b> {saveError}
            </span>
            <button
              type="button"
              onClick={() => setSaveError(null)}
              className="underline hover:text-encre"
            >
              Fermer
            </button>
          </div>
        </div>
      )}

      {showCommit && (
        <div className="border-b border-trait bg-creme-50 px-5 py-4">
          <div className="mx-auto max-w-7xl">
            <VersionCommitPanel
              programId={prog.id}
              slug={prog.slug}
              currentVersion={prog.version}
              visibility={visibility}
              isOwner={role === "proprietaire"}
              onClose={() => setShowCommit(false)}
              onCommit={(v, meta) => {
                setProg((p) => ({
                  ...p,
                  version: v,
                  ...(meta?.published && meta.versionId
                    ? { publishedVersionId: meta.versionId }
                    : {}),
                  ...(meta?.madePublic ? { visibility: "public" } : {}),
                }));
                if (meta?.madePublic) setVisibility("public");
              }}
            />
          </div>
        </div>
      )}

      {progressStats.total > 0 && (
        <div className="border-b border-trait bg-creme-100/70 px-5 py-2 text-xs text-encre-soft">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-3">
              <span className="font-medium text-encre">
                Avancement ({progressStats.total} mesures) :
              </span>
              <span className="text-verifie">
                {progressStats.counts.validee} validée{progressStats.counts.validee > 1 ? "s" : ""}
              </span>
              <span>{progressStats.counts.redaction} en rédaction</span>
              <span className="text-or">{progressStats.counts.a_chiffrer} à chiffrer</span>
              <span>{progressStats.counts.relecture} en relecture</span>
              <span className="text-encre-muted">
                {progressStats.counts.idee} idée{progressStats.counts.idee > 1 ? "s" : ""}
              </span>
            </div>
            {role === "referent" && (
              <span className="rounded-full border border-capital-eau/40 bg-capital-eau/10 px-2.5 py-0.5 text-capital-eau">
                Commission : {scopedBlocIds.length} bloc(s) assigné(s)
              </span>
            )}
          </div>
        </div>
      )}

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-6 px-5 py-6 lg:grid-cols-[300px_1fr]">
        <aside>
          <div className="mb-2 flex items-center justify-between">
            <span className="label">Arborescence</span>
          </div>
          <div className="rounded-lg border border-trait bg-surface p-2">
            <ProgramTree
              program={prog}
              selection={selection}
              onSelect={setSelection}
              onReorder={reorder}
            />
          </div>
          <div className="mt-2 flex flex-wrap gap-1.5">
            {addButtons.map((b) => (
              <button
                key={b.label}
                onClick={b.onClick}
                disabled={b.disabled}
                className="btn px-2.5 py-1.5 text-xs disabled:cursor-not-allowed disabled:opacity-40"
              >
                {b.label}
              </button>
            ))}
          </div>
          <p className="mt-2 text-[11px] text-encre-muted">
            L&apos;ajout se fait sous le nœud sélectionné (chapitre → dans le bloc actif,
            etc.).
          </p>
        </aside>

        <main>
          {isOutOfReferentScope && (
            <div className="mb-4 rounded-lg border border-or-border bg-or-bg/40 px-4 py-3 text-xs text-encre-soft">
              <b className="text-encre">Lecture seule (périmètre commission) :</b> votre
              rôle <b>Référent</b> limite l&apos;édition aux blocs qui vous sont assignés.
              Sélectionnez un de vos blocs dans l&apos;arborescence pour enregistrer des
              modifications.
            </div>
          )}
          {found?.kind === "measure" && (
            <MeasureEditor
              key={found.measure.id}
              programId={prog.id}
              measure={found.measure}
              allMeasures={allMeasures}
              isKey={found.isKey}
              saving={saving}
              onToggleKey={() =>
                setKeyMeasure(found.intention.id, found.isKey ? "" : found.measure.id)
              }
              onChange={(patch) => updateMeasureLocal(found.measure.id, patch)}
              onSave={(input) => persistMeasure(found.measure.id, input)}
              onDelete={() => deleteNode(found.measure.id)}
            />
          )}
          {found?.kind === "intention" && (
            <IntentionEditor
              key={found.intention.id}
              intention={found.intention}
              saving={saving}
              onChange={(patch) => updateIntentionLocal(found.intention.id, patch)}
              onSave={(patch) => persistIntention(found.intention.id, patch)}
              onSelectKey={(mid) => setKeyMeasure(found.intention.id, mid)}
              onDelete={() => deleteNode(found.intention.id)}
            />
          )}
          {found?.kind === "bloc" && (
            <NodeTitleEditor
              key={found.id}
              kind="Bloc"
              title={found.title}
              intro={found.intro}
              copiedFrom={found.copiedFrom}
              reuses={found.reuses}
              sources={found.sources}
              saving={saving}
              onSave={(patch) => saveBloc(found.id, patch)}
              onDelete={() => deleteNode(found.id)}
            />
          )}
          {found?.kind === "chapter" && (
            <NodeTitleEditor
              key={found.id}
              kind="Chapitre"
              title={found.title}
              intro={found.intro}
              copiedFrom={found.copiedFrom}
              reuses={found.reuses}
              sources={found.sources}
              saving={saving}
              onSave={(patch) => saveChapter(found.id, patch)}
              onDelete={() => deleteNode(found.id)}
            />
          )}
          {found?.kind === "programme" && (
            <ProgramSettingsEditor
              key={prog.id}
              programId={prog.id}
              title={prog.title}
              resume={prog.resume}
              visibility={visibility}
              slug={prog.slug}
              hasActivePreviewToken={prog.hasActivePreviewToken}
              previewTokenExpiresAt={prog.previewTokenExpiresAt}
              saving={saving}
              onSave={(patch) => saveProgram(patch)}
            />
          )}
          {found?.kind === "avant-propos" && (
            <div className="space-y-5">
              <div className="label">Édition · Avant-propos</div>
              <div className="card p-5">
                <div className="label mb-1">Récit d&apos;ouverture du programme</div>
                <textarea
                  className="field min-h-[220px]"
                  value={prog.avantPropos}
                  onChange={(e) =>
                    setProg((p) => ({ ...p, avantPropos: e.target.value }))
                  }
                />
                <p className="mt-2 text-xs text-encre-muted">
                  La vision d&apos;ensemble, le cap, les priorités — distinct du
                  chiffrage. <IndicatifTag />
                </p>
                <div className="mt-3 flex justify-end">
                  <button
                    className="btn btn-primary"
                    disabled={saving}
                    onClick={() => saveAvantPropos(prog.avantPropos)}
                  >
                    {saving ? "Enregistrement…" : "Enregistrer"}
                  </button>
                </div>
              </div>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

// ── Navigation dans l'arbre local ───────────────────────────────────────────

type Found =
  | { kind: "measure"; measure: Measure; intention: Intention; isKey: boolean }
  | { kind: "intention"; intention: Intention }
  | { kind: "bloc"; id: string; title: string; intro?: string; copiedFrom?: Provenance; reuses?: number; sources?: Source[] }
  | { kind: "chapter"; id: string; title: string; intro?: string; copiedFrom?: Provenance; reuses?: number; sources?: Source[] }
  | { kind: "avant-propos" }
  | { kind: "programme" };

function findNode(program: Program, sel: Selection): Found | null {
  if (sel.kind === "programme") return { kind: "programme" };
  if (sel.kind === "avant-propos") return { kind: "avant-propos" };
  for (const bloc of program.blocs) {
    if (sel.kind === "bloc" && bloc.id === sel.id) {
      return {
        kind: "bloc",
        id: bloc.id,
        title: bloc.title,
        intro: bloc.intro,
        copiedFrom: bloc.copiedFrom,
        reuses: bloc.reuses,
        sources: bloc.sources,
      };
    }
    for (const chapter of bloc.chapters) {
      if (sel.kind === "chapter" && chapter.id === sel.id) {
        return {
          kind: "chapter",
          id: chapter.id,
          title: chapter.title,
          intro: chapter.intro,
          copiedFrom: chapter.copiedFrom,
          reuses: chapter.reuses,
          sources: chapter.sources,
        };
      }
      for (const intention of chapter.intentions) {
        if (sel.kind === "intention" && intention.id === sel.id) {
          return { kind: "intention", intention };
        }
        if (sel.kind === "measure") {
          const measure = intention.measures.find((m) => m.id === sel.id);
          if (measure) {
            return {
              kind: "measure",
              measure,
              intention,
              isKey: intention.keyMeasureId === measure.id,
            };
          }
        }
      }
    }
  }
  return null;
}

// Contexte d'insertion : ascendance du nœud sélectionné, avec repli sur le
// dernier conteneur existant pour que « + Chapitre/Intention/Mesure » ait
// toujours une cible sensée.
function contextIds(
  program: Program,
  sel: Selection,
): { blocId?: string; chapterId?: string; intentionId?: string } {
  let blocId: string | undefined;
  let chapterId: string | undefined;
  let intentionId: string | undefined;

  for (const b of program.blocs) {
    if (sel.kind === "bloc" && sel.id === b.id) blocId = b.id;
    for (const c of b.chapters) {
      if (sel.kind === "chapter" && sel.id === c.id) {
        blocId = b.id;
        chapterId = c.id;
      }
      for (const it of c.intentions) {
        if (sel.kind === "intention" && sel.id === it.id) {
          blocId = b.id;
          chapterId = c.id;
          intentionId = it.id;
        }
        if (sel.kind === "measure" && it.measures.some((m) => m.id === sel.id)) {
          blocId = b.id;
          chapterId = c.id;
          intentionId = it.id;
        }
      }
    }
  }

  const lastBloc = program.blocs[program.blocs.length - 1];
  if (!blocId) blocId = lastBloc?.id;
  const bloc = program.blocs.find((b) => b.id === blocId);
  if (!chapterId) chapterId = bloc?.chapters[bloc.chapters.length - 1]?.id;
  const chap = bloc?.chapters.find((c) => c.id === chapterId);
  if (!intentionId) intentionId = chap?.intentions[chap.intentions.length - 1]?.id;

  return { blocId, chapterId, intentionId };
}
