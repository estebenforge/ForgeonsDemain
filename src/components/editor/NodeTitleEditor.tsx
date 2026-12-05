"use client";

import { useState } from "react";
import type { Provenance, Source } from "@/types";
import { SourcesEditor } from "@/components/SourcesEditor";
import { DeleteButton } from "./DeleteButton";

// Éditeur d'un bloc ou d'un chapitre : titre + introduction facultative (un
// avant-propos dédié au conteneur, sans chiffrage). Si le nœud a été pioché
// ailleurs (fork), on affiche sa provenance ; éditer son titre ou son intro
// CONSERVE le crédit — un conteneur ne perd sa mention « piochée dans » que si
// sa composition change (ajout/suppression de mesures ou de nœuds enfants).
export function NodeTitleEditor({
  kind,
  title,
  intro,
  copiedFrom,
  reuses,
  sources,
  saving,
  onSave,
  onDelete,
}: {
  kind: "Bloc" | "Chapitre";
  title: string;
  intro?: string;
  copiedFrom?: Provenance;
  reuses?: number;
  sources?: Source[];
  saving: boolean;
  onSave: (patch: { title: string; intro: string; sources: Source[] }) => void;
  onDelete: () => void;
}) {
  const [value, setValue] = useState(title);
  const [introValue, setIntroValue] = useState(intro ?? "");
  const [sourcesValue, setSourcesValue] = useState<Source[]>(sources ?? []);

  const lower = kind.toLowerCase();

  function save() {
    onSave({ title: value.trim(), intro: introValue.trim(), sources: sourcesValue });
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="label">Édition · {kind}</div>
        <DeleteButton
          label={`ce ${lower}${kind === "Bloc" ? " (et son contenu)" : " (et ses intentions)"}`}
          onDelete={onDelete}
        />
      </div>

      {copiedFrom && (
        <div className="rounded-lg border border-or-border bg-or-bg/40 px-3 py-2 text-xs text-encre-soft">
          ⧉ Pioché dans « {copiedFrom.programTitle} ». Éditer le titre ou l&apos;intro
          conserve le crédit ; ajouter ou supprimer une mesure/un nœud fait perdre la
          mention à ce {lower} (et à ses parents).
        </div>
      )}
      {reuses ? (
        <div className="text-xs text-encre-muted">
          ⑂ Ce {lower} a été réutilisé {reuses} fois dans d&apos;autres programmes.
        </div>
      ) : null}

      <div className="card p-5">
        <div className="label mb-1">Titre du {kind.toLowerCase()}</div>
        <input
          className="field text-base font-medium"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <p className="mt-2 text-xs text-encre-muted">
          {kind === "Bloc"
            ? "Une grande partie thématique du programme."
            : "Un sous-thème à l'intérieur du bloc."}
        </p>

        <div className="label mb-1 mt-4 flex items-center gap-2">
          Introduction
          <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[11px] normal-case tracking-normal text-encre-muted">
            Facultatif
          </span>
        </div>
        <textarea
          className="field min-h-[110px]"
          value={introValue}
          onChange={(e) => setIntroValue(e.target.value)}
          placeholder={`Un avant-propos dédié à ce ${kind.toLowerCase()} : le récit, le cap, ce qu'il vise. Distinct du chiffrage.`}
        />

        <div className="mt-4">
          <SourcesEditor sources={sourcesValue} onChange={setSourcesValue} />
        </div>
        <div className="mt-3 flex justify-end">
          <button
            className="btn btn-primary"
            disabled={saving || value.trim().length === 0}
            onClick={save}
          >
            {saving ? "Enregistrement…" : "Enregistrer"}
          </button>
        </div>
      </div>
    </div>
  );
}
