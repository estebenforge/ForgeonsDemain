import type { ProgramDiff, MeasureDiffEntry, StructuralEntry } from "@/lib/diff";

// Affichage lecture seule du diff entre deux versions. Rendu côté serveur (pas de
// state client). On filtre les inchangées par défaut pour ne montrer que ce qui a bougé.

const STATUS_COLORS: Record<MeasureDiffEntry["status"], string> = {
  added: "border-l-4 border-capital-biodiv bg-capital-biodiv/5",
  removed: "border-l-4 border-conteste bg-conteste/5",
  modified: "border-l-4 border-or-border bg-or-bg/20",
  unchanged: "border-l-4 border-transparent",
};
const STATUS_LABELS: Record<MeasureDiffEntry["status"], string> = {
  added: "+ Ajoutée",
  removed: "− Supprimée",
  modified: "~ Modifiée",
  unchanged: "= Inchangée",
};
const STATUS_TEXT: Record<MeasureDiffEntry["status"], string> = {
  added: "text-capital-biodiv",
  removed: "text-conteste",
  modified: "text-or",
  unchanged: "text-encre-ghost",
};

export function VersionDiffView({
  diff,
  showUnchanged = false,
}: {
  diff: ProgramDiff;
  showUnchanged?: boolean;
}) {
  const { structural, measures, stats } = diff;
  const visible = showUnchanged
    ? measures
    : measures.filter((m) => m.status !== "unchanged");

  return (
    <div className="space-y-6">
      {/* Résumé */}
      <div className="flex flex-wrap gap-3">
        {stats.added > 0 && (
          <StatBadge n={stats.added} label="ajoutée" color="bg-capital-biodiv/10 text-capital-biodiv border-capital-biodiv/30" />
        )}
        {stats.removed > 0 && (
          <StatBadge n={stats.removed} label="supprimée" color="bg-conteste/10 text-conteste border-conteste/30" />
        )}
        {stats.modified > 0 && (
          <StatBadge n={stats.modified} label="modifiée" color="bg-or-bg text-or border-or-border" />
        )}
        {stats.unchanged > 0 && (
          <StatBadge n={stats.unchanged} label="inchangée" color="bg-creme-100 text-encre-ghost border-trait" />
        )}
      </div>

      {/* Changements structurels */}
      {structural.length > 0 && (
        <div className="card p-4">
          <div className="label mb-2">Changements structurels (blocs / chapitres)</div>
          <div className="space-y-1">
            {structural.map((s, i) => (
              <StructuralRow key={i} entry={s} />
            ))}
          </div>
        </div>
      )}

      {/* Mesures */}
      {visible.length === 0 && (
        <p className="text-sm text-encre-muted">
          {stats.unchanged > 0 && !showUnchanged
            ? `Aucun changement visible — ${stats.unchanged} mesure${stats.unchanged > 1 ? "s" : ""} inchangée${stats.unchanged > 1 ? "s" : ""}.`
            : "Aucune différence entre ces deux versions."}
        </p>
      )}

      <div className="space-y-2">
        {visible.map((entry) => (
          <MeasureRow key={entry.id} entry={entry} />
        ))}
      </div>
    </div>
  );
}

function StatBadge({
  n,
  label,
  color,
}: {
  n: number;
  label: string;
  color: string;
}) {
  return (
    <span className={`inline-flex items-center gap-1 rounded-full border px-3 py-1 text-xs ${color}`}>
      <b>{n}</b> mesure{n > 1 ? "s" : ""} {label}{n > 1 ? "s" : ""}
    </span>
  );
}

function StructuralRow({ entry }: { entry: StructuralEntry }) {
  const color = entry.status === "added" ? "text-capital-biodiv" : "text-conteste";
  const icon = entry.status === "added" ? "+" : "−";
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className={`font-mono font-bold ${color}`}>{icon}</span>
      <span className="rounded border border-trait bg-creme-100 px-1.5 py-0.5 text-[10px] text-encre-muted">
        {entry.kind}
      </span>
      <span className="text-encre-soft">{entry.title}</span>
    </div>
  );
}

function MeasureRow({ entry }: { entry: MeasureDiffEntry }) {
  return (
    <div className={`rounded-card px-4 py-3 ${STATUS_COLORS[entry.status]}`}>
      <div className="flex items-start justify-between gap-2">
        <div>
          <span className={`text-[10px] font-mono uppercase tracking-wider ${STATUS_TEXT[entry.status]}`}>
            {STATUS_LABELS[entry.status]}
          </span>
          <div className="mt-0.5 font-medium leading-snug">{entry.title}</div>
          <div className="mt-0.5 text-[11px] text-encre-ghost">
            {entry.bloc} › {entry.chapter} › {entry.intention}
          </div>
        </div>
      </div>
      {entry.changes.length > 0 && (
        <ul className="mt-2 space-y-0.5">
          {entry.changes.map((c, i) => (
            <li key={i} className="text-xs text-encre-soft">
              · {c}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
