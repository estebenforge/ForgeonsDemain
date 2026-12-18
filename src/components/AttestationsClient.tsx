"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { VerifBadge } from "@/components/ui";
import {
  deleteAttestationAction,
  upsertAttestationAction,
} from "@/app/(public)/programme/[slug]/attestations/actions";
import { safeHttpUrl } from "@/lib/validation";
import type {
  AttestationAspect,
  AttestationRecord,
  AttestationStance,
  AttestationTargetType,
} from "@/types";

export interface AuditableMeasureOption {
  id: string;
  title: string;
  blocTitle: string;
}

const STANCE_META: Record<AttestationStance, { label: string; cls: string }> = {
  atteste: {
    label: "✓ Attesté",
    cls: "border-verifie/40 bg-verifie/10 text-verifie",
  },
  reserve: {
    label: "△ Avec réserve",
    cls: "border-or-border bg-or-bg text-or",
  },
  conteste: {
    label: "✕ Contesté",
    cls: "border-conteste-border bg-conteste-bg text-conteste",
  },
};

export function AttestationsClient({
  programId,
  slug,
  currentUserId,
  canAudit,
  initialAttestations,
  measures,
  defaultTargetType = "program",
  defaultTargetId,
}: {
  programId: string;
  slug: string;
  currentUserId: string | null;
  canAudit: boolean;
  initialAttestations: AttestationRecord[];
  measures: AuditableMeasureOption[];
  defaultTargetType?: AttestationTargetType;
  defaultTargetId?: string;
}) {
  const router = useRouter();
  const [attestations, setAttestations] = useState(initialAttestations);
  const [filterAspect, setFilterAspect] = useState<"all" | AttestationAspect>("all");
  const [filterStance, setFilterStance] = useState<"all" | AttestationStance>("all");

  // Formulaire auditeur
  const [targetType, setTargetType] = useState<AttestationTargetType>(defaultTargetType);
  const [targetId, setTargetId] = useState(
    defaultTargetType === "measure"
      ? (defaultTargetId ?? measures[0]?.id ?? "")
      : programId,
  );
  const [aspect, setAspect] = useState<AttestationAspect>("budget");
  const [stance, setStance] = useState<AttestationStance>("atteste");
  const [rationale, setRationale] = useState("");
  const [sourceLabel, setSourceLabel] = useState("");
  const [sourceUrl, setSourceUrl] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, startSave] = useTransition();

  const measureTitleById = new Map(measures.map((m) => [m.id, m.title]));

  const filtered = attestations.filter(
    (a) =>
      (filterAspect === "all" || a.aspect === filterAspect) &&
      (filterStance === "all" || a.stance === filterStance),
  );

  const counts = {
    atteste: attestations.filter((a) => a.stance === "atteste").length,
    reserve: attestations.filter((a) => a.stance === "reserve").length,
    conteste: attestations.filter((a) => a.stance === "conteste").length,
  };

  function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    startSave(async () => {
      const effectiveTargetId = targetType === "program" ? programId : targetId;
      const res = await upsertAttestationAction({
        programId,
        slug,
        targetType,
        targetId: effectiveTargetId,
        aspect,
        stance,
        rationale,
        sourceLabel: sourceLabel.trim() || undefined,
        sourceUrl: sourceUrl.trim() || undefined,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setAttestations((prev) => [
        res.attestation,
        ...prev.filter((x) => x.id !== res.attestation.id),
      ]);
      setRationale("");
      setSourceLabel("");
      setSourceUrl("");
      router.refresh();
    });
  }

  function remove(id: string) {
    startSave(async () => {
      const res = await deleteAttestationAction({ programId, slug, attestationId: id });
      if (res.ok) {
        setAttestations((prev) => prev.filter((x) => x.id !== id));
        router.refresh();
      }
    });
  }

  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_360px]">
      {/* Liste des attestations */}
      <section className="space-y-4">
        <div className="grid grid-cols-3 gap-3">
          <div className="card p-3">
            <div className="label text-[10px]">Attestées</div>
            <div className="mt-1 font-mono text-xl font-semibold text-verifie">
              {counts.atteste}
            </div>
          </div>
          <div className="card p-3">
            <div className="label text-[10px]">Avec réserve</div>
            <div className="mt-1 font-mono text-xl font-semibold text-or">
              {counts.reserve}
            </div>
          </div>
          <div className="card p-3">
            <div className="label text-[10px]">Contestées</div>
            <div className="mt-1 font-mono text-xl font-semibold text-conteste">
              {counts.conteste}
            </div>
          </div>
        </div>

        {/* Filtres */}
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="label text-[10px]">Filtre :</span>
          {(["all", "budget", "ecologie"] as const).map((asp) => (
            <button
              key={asp}
              type="button"
              onClick={() => setFilterAspect(asp)}
              className={`rounded-full border px-2.5 py-1 ${
                filterAspect === asp
                  ? "border-encre bg-encre text-creme-50"
                  : "border-trait bg-surface text-encre-muted"
              }`}
            >
              {asp === "all" ? "Tous volets" : asp === "budget" ? "Budget (€)" : "Écologie"}
            </button>
          ))}
          <span className="text-encre-ghost">·</span>
          {(["all", "atteste", "reserve", "conteste"] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setFilterStance(st)}
              className={`rounded-full border px-2.5 py-1 ${
                filterStance === st
                  ? "border-encre bg-encre text-creme-50"
                  : "border-trait bg-surface text-encre-muted"
              }`}
            >
              {st === "all" ? "Tous avis" : STANCE_META[st].label}
            </button>
          ))}
        </div>

        {filtered.length === 0 ? (
          <div className="card p-6 text-sm text-encre-muted">
            Aucune attestation publiée correspondant à ces critères.
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((a) => (
              <div key={a.id} className="card p-4 space-y-2">
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2 text-sm">
                    <span className="font-medium">{a.auditorName ?? a.auditorId}</span>
                    {a.auditorBadge && (
                      <VerifBadge badge={a.auditorBadge} verified={Boolean(a.auditorVerified)} />
                    )}
                    <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5 text-[10px] uppercase text-encre-muted">
                      {a.aspect === "budget" ? "Budget (€)" : "Écologie"}
                    </span>
                    {a.versionLabel && (
                      <span className="font-mono text-[11px] text-encre-ghost">
                        v{a.versionLabel}
                      </span>
                    )}
                  </div>
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-xs font-medium ${STANCE_META[a.stance].cls}`}
                  >
                    {STANCE_META[a.stance].label}
                  </span>
                </div>

                <div className="text-xs text-encre-muted">
                  Cible :{" "}
                  {a.targetType === "program" ? (
                    <b className="text-encre">Programme d&apos;ensemble</b>
                  ) : (
                    <Link
                      href={`/programme/${slug}/mesure/${a.targetId}`}
                      className="font-medium text-encre underline hover:opacity-80"
                    >
                      {measureTitleById.get(a.targetId) ?? a.targetId}
                    </Link>
                  )}
                </div>

                <p className="whitespace-pre-wrap text-sm text-encre-soft">{a.rationale}</p>

                {a.sources.length > 0 && (
                  <div className="flex flex-wrap gap-2 text-xs">
                    {a.sources.map((s, idx) => {
                      const safe = safeHttpUrl(s.url);
                      return safe ? (
                        <a
                          key={idx}
                          href={safe}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-encre-muted underline hover:text-encre"
                        >
                          ↗ {s.label}
                        </a>
                      ) : null;
                    })}
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 text-[11px] text-encre-ghost">
                  <span>
                    Méthodologie {a.methodologyVersion} ·{" "}
                    {new Date(a.updatedAt).toLocaleDateString("fr-FR")}
                  </span>
                  {currentUserId === a.auditorId && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => remove(a.id)}
                      className="text-conteste hover:underline"
                    >
                      Retirer mon attestation
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Formulaire de publication d'attestation */}
      <aside>
        <div className="card p-5 space-y-4">
          <div className="label">Publier une attestation d&apos;audit</div>
          {!canAudit ? (
            <p className="text-xs text-encre-muted">
              Les attestations sont distinctes des étoiles de popularité. Elles sont réservées
              aux comptes ayant le rôle <b>Auditeur</b> sur ce programme ou un badge certifié
              (expert / association).
            </p>
          ) : (
            <form onSubmit={submit} className="space-y-3 text-sm">
              <div>
                <div className="label mb-1 text-[10px]">Cible</div>
                <select
                  className="field text-xs"
                  value={targetType}
                  onChange={(e) => {
                    const next = e.target.value as AttestationTargetType;
                    setTargetType(next);
                    setTargetId(next === "program" ? programId : (measures[0]?.id ?? ""));
                  }}
                >
                  <option value="program">Programme d&apos;ensemble</option>
                  {measures.length > 0 && <option value="measure">Une mesure précise</option>}
                </select>
              </div>

              {targetType === "measure" && (
                <div>
                  <div className="label mb-1 text-[10px]">Mesure</div>
                  <select
                    className="field text-xs"
                    value={targetId}
                    onChange={(e) => setTargetId(e.target.value)}
                  >
                    {measures.map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.title} ({m.blocTitle})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <div className="label mb-1 text-[10px]">Volet audité</div>
                  <select
                    className="field text-xs"
                    value={aspect}
                    onChange={(e) => setAspect(e.target.value as AttestationAspect)}
                  >
                    <option value="budget">Budget (€)</option>
                    <option value="ecologie">Écologie (Budget Vert)</option>
                  </select>
                </div>
                <div>
                  <div className="label mb-1 text-[10px]">Position</div>
                  <select
                    className="field text-xs"
                    value={stance}
                    onChange={(e) => setStance(e.target.value as AttestationStance)}
                  >
                    <option value="atteste">✓ Attesté</option>
                    <option value="reserve">△ Avec réserve</option>
                    <option value="conteste">✕ Contesté</option>
                  </select>
                </div>
              </div>

              <div>
                <div className="label mb-1 text-[10px]">Argumentaire &amp; vérification</div>
                <textarea
                  required
                  minLength={10}
                  className="field min-h-[100px] text-xs"
                  placeholder="Expliquez les hypothèses vérifiées, les écarts relevés ou les réserves méthodologiques…"
                  value={rationale}
                  onChange={(e) => setRationale(e.target.value)}
                />
              </div>

              <div>
                <div className="label mb-1 text-[10px]">Source (optionnel)</div>
                <input
                  type="text"
                  className="field mb-1.5 text-xs"
                  placeholder="Libellé (ex. Rapport Cour des comptes 2026)"
                  value={sourceLabel}
                  onChange={(e) => setSourceLabel(e.target.value)}
                />
                <input
                  type="url"
                  className="field text-xs"
                  placeholder="https://…"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                />
              </div>

              {error && <p className="text-xs text-conteste">{error}</p>}

              <button
                type="submit"
                disabled={saving}
                className="btn btn-primary w-full py-2 text-xs"
              >
                {saving ? "Publication…" : "Publier mon attestation"}
              </button>
            </form>
          )}
        </div>
      </aside>
    </div>
  );
}
