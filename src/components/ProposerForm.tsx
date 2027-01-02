"use client";

import { useState } from "react";
import type {
  CapitalValue,
  IndicativeCosting,
  PropositionKind,
  PropositionPayload,
} from "@/types";
import { newIntention, newMeasure } from "@/lib/factories";
import { IndicatifTag } from "@/components/ui";
import { createPropositionAction } from "@/app/(public)/programme/[slug]/propositions/actions";

// Données minimales de l'arbre pour les sélecteurs / le pré-remplissage.
export interface MeasureLite {
  id: string;
  title: string;
  body: string;
  costing: IndicativeCosting;
  intentionTitle: string;
}
export interface IntentionLite {
  id: string;
  title: string;
  chapterTitle: string;
}
export interface ChapterLite {
  id: string;
  title: string;
  blocTitle: string;
}

const KINDS: { key: PropositionKind; label: string }[] = [
  { key: "nouvelle-mesure", label: "＋ Nouvelle mesure" },
  { key: "modifier-mesure", label: "✎ Modifier une mesure" },
  { key: "nouvelle-intention", label: "＋ Nouvelle intention" },
  { key: "modifier-sens", label: "✎ Modifier « le sens »" },
];

function emptyCosting(): IndicativeCosting {
  return {
    budget: { display: "Non chiffré" },
    co2: { display: "n/a" },
    sols: { display: "n/a" },
    biodiversite: { display: "≈" },
    eau: { display: "n/a" },
  };
}

export function ProposerForm({
  programId,
  slug,
  measures,
  intentions,
  chapters,
  initial,
}: {
  programId: string;
  slug: string;
  measures: MeasureLite[];
  intentions: IntentionLite[];
  chapters: ChapterLite[];
  initial: {
    kind: PropositionKind;
    measureId?: string;
    intentionId?: string;
    fromThreadId?: string;
  };
}) {
  const [kind, setKind] = useState<PropositionKind>(initial.kind);
  const [intentionId, setIntentionId] = useState(initial.intentionId ?? intentions[0]?.id ?? "");
  const [chapterId, setChapterId] = useState(chapters[0]?.id ?? "");
  const initialMeasure = measures.find((m) => m.id === initial.measureId) ?? measures[0];
  const [measureId, setMeasureId] = useState(initialMeasure?.id ?? "");
  const [title, setTitle] = useState(
    initial.kind === "modifier-mesure" ? (initialMeasure?.title ?? "") : "",
  );
  const [body, setBody] = useState(
    initial.kind === "modifier-mesure" ? (initialMeasure?.body ?? "") : "",
  );
  const [sens, setSens] = useState("");
  const [costing, setCosting] = useState<IndicativeCosting>(
    initial.kind === "modifier-mesure" ? (initialMeasure?.costing ?? emptyCosting()) : emptyCosting(),
  );
  const [suggestKey, setSuggestKey] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function selectMeasure(id: string) {
    setMeasureId(id);
    const m = measures.find((x) => x.id === id);
    if (m) {
      setTitle(m.title);
      setBody(m.body);
      setCosting(m.costing);
    }
  }

  const cap = (key: keyof IndicativeCosting, label: string, tone = "text-encre") => (
    <div>
      <div className="label mb-1">{label}</div>
      <input
        className={`field ${tone}`}
        value={costing[key].display}
        onChange={(e) =>
          setCosting({
            ...costing,
            [key]: { ...costing[key], display: e.target.value } as CapitalValue,
          })
        }
      />
    </div>
  );

  async function submit() {
    setError(null);
    if (kind === "nouvelle-mesure" && !intentionId) {
      setError("Aucune intention disponible pour accueillir cette mesure.");
      return;
    }
    if (kind === "modifier-mesure" && !measureId) {
      setError("Aucune mesure disponible à modifier.");
      return;
    }
    if (kind === "nouvelle-intention" && !chapterId) {
      setError("Aucun chapitre disponible pour accueillir cette intention.");
      return;
    }
    if (kind === "modifier-sens" && (!intentionId || !sens.trim())) {
      setError("Veuillez sélectionner une intention et rédiger le sens proposé.");
      return;
    }
    if (
      (kind === "nouvelle-mesure" || kind === "modifier-mesure" || kind === "nouvelle-intention") &&
      !title.trim()
    ) {
      setError("Veuillez saisir un titre pour votre proposition.");
      return;
    }

    setSubmitting(true);
    let payload: PropositionPayload;
    let targetLabel = "";
    let avant: string | undefined;
    let apres: string | undefined;

    if (kind === "nouvelle-mesure") {
      const measure = { ...newMeasure(), title: title.trim(), body, costing };
      payload = { kind, intentionId, measure, suggestKey };
      targetLabel = intentions.find((i) => i.id === intentionId)?.title ?? "intention";
      apres = measure.title;
    } else if (kind === "modifier-mesure") {
      const orig = measures.find((m) => m.id === measureId);
      payload = { kind, measureId, patch: { title: title.trim(), body, costing } };
      targetLabel = orig?.title ?? "mesure";
      avant = orig?.title;
      apres = title.trim();
    } else if (kind === "nouvelle-intention") {
      const intention = { ...newIntention(), title: title.trim(), sens };
      payload = { kind, chapterId, intention };
      targetLabel = chapters.find((c) => c.id === chapterId)?.title ?? "chapitre";
      apres = intention.title;
    } else {
      payload = { kind, intentionId, sens: sens.trim() };
      targetLabel = intentions.find((i) => i.id === intentionId)?.title ?? "intention";
      apres = "« le sens » réécrit";
    }

    try {
      await createPropositionAction({
        programId,
        slug,
        kind,
        targetLabel,
        avant,
        apres,
        sourceThreadId: initial.fromThreadId,
        payload,
      });
    } catch (err) {
      if (
        err &&
        typeof err === "object" &&
        "digest" in err &&
        typeof (err as { digest?: unknown }).digest === "string" &&
        (err as { digest: string }).digest.startsWith("NEXT_REDIRECT")
      ) {
        throw err;
      }
      setError(
        err instanceof Error
          ? err.message
          : "Impossible d'envoyer la proposition pour le moment.",
      );
      setSubmitting(false);
    }
  }

  const showMeasureFields = kind === "nouvelle-mesure" || kind === "modifier-mesure";

  return (
    <div className="space-y-5">
      {/* Type de proposition */}
      <div className="card p-5">
        <div className="label mb-2">Type de proposition</div>
        <div className="flex flex-wrap gap-2">
          {KINDS.map((k) => (
            <button
              key={k.key}
              onClick={() => setKind(k.key)}
              className={`pill ${kind === k.key ? "pill-active" : ""}`}
            >
              {k.label}
            </button>
          ))}
        </div>
      </div>

      {/* Rattachement / cible */}
      <div className="card p-5">
        {kind === "nouvelle-mesure" && (
          <>
            <div className="label mb-1">Rattacher à une intention</div>
            <select
              className="field"
              value={intentionId}
              onChange={(e) => setIntentionId(e.target.value)}
            >
              {intentions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title} — {i.chapterTitle}
                </option>
              ))}
            </select>
          </>
        )}
        {kind === "modifier-mesure" && (
          <>
            <div className="label mb-1">Mesure à modifier</div>
            <select className="field" value={measureId} onChange={(e) => selectMeasure(e.target.value)}>
              {measures.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.title}
                </option>
              ))}
            </select>
          </>
        )}
        {kind === "nouvelle-intention" && (
          <>
            <div className="label mb-1">Rattacher à un chapitre</div>
            <select className="field" value={chapterId} onChange={(e) => setChapterId(e.target.value)}>
              {chapters.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.title} — {c.blocTitle}
                </option>
              ))}
            </select>
          </>
        )}
        {kind === "modifier-sens" && (
          <>
            <div className="label mb-1">Intention concernée</div>
            <select className="field" value={intentionId} onChange={(e) => setIntentionId(e.target.value)}>
              {intentions.map((i) => (
                <option key={i.id} value={i.id}>
                  {i.title} — {i.chapterTitle}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {/* Contenu proposé */}
      <div className="card p-5">
        <div className="label mb-2">Contenu proposé</div>

        {(kind === "nouvelle-mesure" || kind === "modifier-mesure" || kind === "nouvelle-intention") && (
          <>
            <div className="label mb-1">Titre</div>
            <input className="field font-medium" value={title} onChange={(e) => setTitle(e.target.value)} />
          </>
        )}

        {showMeasureFields && (
          <>
            <div className="label mb-1 mt-4">Corps de la mesure</div>
            <textarea className="field min-h-[90px]" value={body} onChange={(e) => setBody(e.target.value)} />

            <div className="mt-4 flex items-center gap-2">
              <span className="font-medium">Chiffrage indicatif proposé</span>
              <IndicatifTag />
            </div>
            <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-5">
              {cap("budget", "Budget €")}
              {cap("co2", "CO₂ (t eq)", "text-capital-co2")}
              {cap("sols", "Sols (m²)", "text-capital-sols")}
              {cap("biodiversite", "Biodiv.", "text-capital-biodiv")}
              {cap("eau", "Eau", "text-capital-eau")}
            </div>
          </>
        )}

        {kind === "nouvelle-mesure" && (
          <label className="mt-4 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={suggestKey} onChange={(e) => setSuggestKey(e.target.checked)} />
            ★ Suggérer comme mesure clé
          </label>
        )}

        {(kind === "nouvelle-intention" || kind === "modifier-sens") && (
          <>
            <div className="label mb-1 mt-4">Le sens — pourquoi cette intention ?</div>
            <textarea className="field min-h-[110px]" value={sens} onChange={(e) => setSens(e.target.value)} />
          </>
        )}
      </div>

      {error && (
        <div className="rounded-lg border border-conteste/40 bg-conteste/10 px-4 py-3 text-xs text-conteste">
          {error}
        </div>
      )}

      <div className="flex items-center justify-between">
        <span className="text-xs text-encre-muted">état initial → « Proposée »</span>
        <button type="button" className="btn btn-primary" onClick={submit} disabled={submitting}>
          {submitting ? "Envoi…" : "Soumettre la proposition"}
        </button>
      </div>
    </div>
  );
}
