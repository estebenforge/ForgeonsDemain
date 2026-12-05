"use client";

import { useState } from "react";
import type { Source } from "@/types";
import { safeHttpUrl } from "@/lib/validation";

// Éditeur de sources/citations réutilisable sur tous les nœuds de l'arbre.
// Sources stockées dans le JSON du nœud (pas de table dédiée — inutile au MVP).
export function SourcesEditor({
  sources,
  onChange,
}: {
  sources?: Source[];
  onChange: (sources: Source[]) => void;
}) {
  const [label, setLabel] = useState("");
  const [url, setUrl] = useState("");
  const list = sources ?? [];

  function add() {
    if (!label.trim()) return;
    const cleanedUrl = url.trim() ? safeHttpUrl(url) : undefined;
    if (url.trim() && !cleanedUrl) return;
    onChange([...list, { label: label.trim(), url: cleanedUrl }]);
    setLabel("");
    setUrl("");
  }

  function remove(i: number) {
    onChange(list.filter((_, idx) => idx !== i));
  }

  return (
    <div>
      <div className="label mb-2 flex items-center gap-2">
        Sources & citations
        <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[10px] normal-case tracking-normal text-encre-muted">
          Optionnel
        </span>
      </div>

      {list.length > 0 && (
        <div className="mb-2 space-y-1">
          {list.map((s, i) => {
            const href = safeHttpUrl(s.url);
            return (
            <div key={i} className="flex items-center gap-2 rounded-lg border border-trait bg-creme-100 px-3 py-1.5 text-sm">
              {href ? (
                <a
                  href={href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex-1 truncate text-verifie underline"
                >
                  {s.label}
                </a>
              ) : (
                <span className="flex-1 text-encre-soft">{s.label}</span>
              )}
              <button
                onClick={() => remove(i)}
                className="shrink-0 text-xs text-encre-ghost hover:text-conteste"
                title="Supprimer"
              >
                ✕
              </button>
            </div>
            );
          })}
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          className="field flex-1 text-xs"
          placeholder="Intitulé de la source (ex. INSEE 2024, Étude ADEME…)"
          value={label}
          onChange={(e) => setLabel(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
        />
        <input
          type="url"
          className="field w-36 text-xs"
          placeholder="https://…"
          value={url}
          onChange={(e) => setUrl(e.target.value)}
          onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); add(); } }}
        />
        <button
          className="btn px-3 py-1.5 text-xs"
          onClick={add}
          disabled={!label.trim()}
        >
          + Ajouter
        </button>
      </div>
    </div>
  );
}

// Affichage lecture seule (vue publique).
export function SourcesList({ sources }: { sources?: Source[] }) {
  if (!sources?.length) return null;
  return (
    <div className="mt-2 flex flex-wrap gap-1.5">
      {sources.map((s, i) => {
        const href = safeHttpUrl(s.url);
        return href ? (
          <a
            key={i}
            href={href}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 rounded border border-verifie/30 bg-verifie/5 px-2 py-0.5 text-[11px] text-verifie hover:underline"
          >
            ↗ {s.label}
          </a>
        ) : (
          <span
            key={i}
            className="inline-flex items-center rounded border border-trait bg-creme-100 px-2 py-0.5 text-[11px] text-encre-muted"
          >
            📎 {s.label}
          </span>
        );
      })}
    </div>
  );
}
