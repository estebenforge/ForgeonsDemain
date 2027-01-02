"use client";

import { useEffect, useState } from "react";
import { forkSubtreeAction } from "@/app/actions";
import { PickaxeIcon } from "./icons";

type ForkKind = "bloc" | "chapter" | "intention" | "measure";

interface TargetIntention {
  id: string;
  title: string;
}
interface TargetChapter {
  id: string;
  title: string;
  intentions: TargetIntention[];
}
interface TargetBloc {
  id: string;
  title: string;
  chapters: TargetChapter[];
}
interface TargetProgram {
  programId: string;
  title: string;
  blocs: TargetBloc[];
}

const LABEL: Record<ForkKind, string> = {
  bloc: "ce bloc",
  chapter: "ce chapitre",
  intention: "cette intention",
  measure: "cette mesure",
};

// « + Piocher dans mon programme » = forker un sous-arbre (mesure, intention,
// chapitre ou bloc) vers un programme éditable. Selon le niveau, on demande la
// chaîne de parents nécessaire (un bloc va à la racine ; une mesure descend
// jusqu'à l'intention d'accueil). Une copie indépendante est créée, avec crédit.
export function ForkButton({
  sourceSlug,
  nodeId,
  kind,
}: {
  sourceSlug: string;
  nodeId: string;
  kind: ForkKind;
}) {
  const [open, setOpen] = useState(false);
  const [targets, setTargets] = useState<TargetProgram[] | null>(null);
  const [programId, setProgramId] = useState("");
  const [blocId, setBlocId] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [intentionId, setIntentionId] = useState("");
  const [busy, setBusy] = useState(false);

  const needBloc = kind !== "bloc";
  const needChapter = kind === "intention" || kind === "measure";
  const needIntention = kind === "measure";

  const program = targets?.find((t) => t.programId === programId);
  const bloc = program?.blocs.find((b) => b.id === blocId);
  const chapter = bloc?.chapters.find((c) => c.id === chapterId);

  // Sélectionne par défaut le premier enfant disponible à chaque niveau requis.
  function pickDefaults(p: TargetProgram | undefined) {
    const b = p?.blocs[0];
    const c = b?.chapters[0];
    const i = c?.intentions[0];
    setBlocId(needBloc ? b?.id ?? "" : "");
    setChapterId(needChapter ? c?.id ?? "" : "");
    setIntentionId(needIntention ? i?.id ?? "" : "");
  }

  useEffect(() => {
    if (!open || targets) return;
    fetch("/api/my-targets")
      .then((r) => r.json())
      .then((t: TargetProgram[]) => {
        setTargets(t);
        if (t[0]) {
          setProgramId(t[0].programId);
          pickDefaults(t[0]);
        }
      })
      .catch(() => setTargets([]));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, targets]);

  // Le parent d'accueil (du niveau juste au-dessus du nœud forké).
  const targetParentId = needIntention
    ? intentionId
    : needChapter
      ? chapterId
      : needBloc
        ? blocId
        : undefined;

  const ready =
    Boolean(programId) &&
    (!needBloc || Boolean(blocId)) &&
    (!needChapter || Boolean(chapterId)) &&
    (!needIntention || Boolean(intentionId));

  async function fork() {
    if (!ready) return;
    setBusy(true);
    await forkSubtreeAction({ sourceSlug, nodeId, targetProgramId: programId, targetParentId });
    setBusy(false);
  }

  const tooltip = `Piocher ${LABEL[kind]} dans mon programme`;

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        title={tooltip}
        aria-label={tooltip}
        className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-trait bg-surface text-encre-soft transition-colors hover:border-encre hover:bg-encre hover:text-creme-50"
      >
        <PickaxeIcon className="h-4 w-4" />
      </button>
    );
  }

  const selectCls = "rounded border border-trait px-1.5 py-1 text-xs";

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 rounded-lg border border-trait bg-surface p-1.5 font-sans normal-case tracking-normal text-encre">
      {targets === null && <span className="text-xs text-encre-muted">Chargement…</span>}
      {targets !== null && targets.length === 0 && (
        <span className="text-xs text-encre-muted">
          Aucun programme éditable —{" "}
          <a href="/connexion" className="underline">
            connectez-vous
          </a>{" "}
          ou créez-en un.
        </span>
      )}
      {targets && targets.length > 0 && (
        <>
          <select
            className={selectCls}
            value={programId}
            onChange={(e) => {
              setProgramId(e.target.value);
              pickDefaults(targets.find((t) => t.programId === e.target.value));
            }}
          >
            {targets.map((t) => (
              <option key={t.programId} value={t.programId}>
                {t.title}
              </option>
            ))}
          </select>

          {needBloc && (
            <select
              className={selectCls}
              value={blocId}
              onChange={(e) => {
                setBlocId(e.target.value);
                const b = program?.blocs.find((x) => x.id === e.target.value);
                setChapterId(needChapter ? b?.chapters[0]?.id ?? "" : "");
                setIntentionId(
                  needIntention ? b?.chapters[0]?.intentions[0]?.id ?? "" : "",
                );
              }}
            >
              {program?.blocs.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.title}
                </option>
              ))}
              {program && program.blocs.length === 0 && (
                <option value="">(aucun bloc — ajoutez-en un)</option>
              )}
            </select>
          )}

          {needChapter && (
            <select
              className={selectCls}
              value={chapterId}
              onChange={(e) => {
                setChapterId(e.target.value);
                const c = bloc?.chapters.find((x) => x.id === e.target.value);
                setIntentionId(needIntention ? c?.intentions[0]?.id ?? "" : "");
              }}
            >
              {bloc?.chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title}
                </option>
              ))}
              {bloc && bloc.chapters.length === 0 && (
                <option value="">(aucun chapitre)</option>
              )}
            </select>
          )}

          {needIntention && (
            <select
              className={selectCls}
              value={intentionId}
              onChange={(e) => setIntentionId(e.target.value)}
            >
              {chapter?.intentions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title}
                </option>
              ))}
              {chapter && chapter.intentions.length === 0 && (
                <option value="">(aucune intention)</option>
              )}
            </select>
          )}

          <button
            type="button"
            onClick={fork}
            disabled={busy || !ready}
            className="btn btn-primary px-2 py-1 text-xs disabled:opacity-40"
          >
            <PickaxeIcon className="h-3.5 w-3.5" />
            <span>{busy ? "…" : "Piocher ici"}</span>
          </button>
        </>
      )}
      <button type="button" onClick={() => setOpen(false)} className="btn px-2 py-1 text-xs">
        Annuler
      </button>
    </span>
  );
}
