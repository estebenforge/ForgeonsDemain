"use client";

import { useMemo, useState, type ReactNode } from "react";
import {
  DndContext,
  PointerSensor,
  KeyboardSensor,
  closestCenter,
  useSensor,
  useSensors,
  type DragEndEvent,
} from "@dnd-kit/core";
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from "@dnd-kit/sortable";
import { restrictToVerticalAxis } from "@dnd-kit/modifiers";
import { CSS } from "@dnd-kit/utilities";
import type { Bloc, MeasureStatus, Program } from "@/types";
import { chainIds, clearProvenanceOn, moveNode } from "@/lib/db/tree-ops";
import type { Selection } from "./Editor";

function buildInitialCollapsed(blocs: Bloc[]): Set<string> {
  let count = 0;
  for (const b of blocs) {
    for (const c of b.chapters) {
      for (const i of c.intentions) count += i.measures.length;
    }
  }
  // Sur les gros programmes (> 25 mesures), replier tous les blocs par défaut
  // pour une navigation instantanée et fluide.
  if (count <= 25) return new Set();
  const s = new Set<string>();
  for (const b of blocs) {
    s.add(b.id);
    for (const c of b.chapters) s.add(c.id);
  }
  return s;
}

// Arborescence : pliable, filtrable, tronquée et réordonnable par glisser-déposer.
export function ProgramTree({
  program,
  selection,
  onSelect,
  onReorder,
}: {
  program: Program;
  selection: Selection;
  onSelect: (s: Selection) => void;
  onReorder: (blocs: Bloc[]) => void;
}) {
  const [collapsed, setCollapsed] = useState<Set<string>>(() =>
    buildInitialCollapsed(program.blocs),
  );
  const [query, setQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | MeasureStatus>("all");

  const filteredBlocs = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q && statusFilter === "all") return program.blocs;
    return program.blocs
      .map((bloc) => {
        const blocMatch = q ? bloc.title.toLowerCase().includes(q) : false;
        const chapters = bloc.chapters
          .map((chap) => {
            const chapMatch = q ? chap.title.toLowerCase().includes(q) : false;
            const intentions = chap.intentions
              .map((intent) => {
                const intMatch = q ? intent.title.toLowerCase().includes(q) : false;
                const measures = intent.measures.filter((m) => {
                  if (statusFilter !== "all" && (m.status ?? "idee") !== statusFilter) {
                    return false;
                  }
                  if (!q || blocMatch || chapMatch || intMatch) return true;
                  return m.title.toLowerCase().includes(q);
                });
                if (measures.length === 0 && (statusFilter !== "all" || !intMatch)) {
                  return null;
                }
                return { ...intent, measures };
              })
              .filter((x): x is NonNullable<typeof x> => x !== null);
            if (intentions.length === 0 && (statusFilter !== "all" || !chapMatch)) {
              return null;
            }
            return { ...chap, intentions };
          })
          .filter((x): x is NonNullable<typeof x> => x !== null);
        if (chapters.length === 0 && (statusFilter !== "all" || !blocMatch)) {
          return null;
        }
        return { ...bloc, chapters };
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
  }, [program.blocs, query, statusFilter]);

  const isFiltering = query.trim().length > 0 || statusFilter !== "all";
  const collapseAll = () => {
    const s = new Set<string>();
    for (const b of program.blocs) {
      s.add(b.id);
      for (const c of b.chapters) s.add(c.id);
    }
    setCollapsed(s);
  };
  const expandAll = () => setCollapsed(new Set());

  const sensors = useSensors(
    // Petite distance d'activation : un clic simple sélectionne, un vrai
    // glissement (>4px) déclenche le drag.
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates }),
  );

  const toggle = (id: string) =>
    setCollapsed((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const isOpen = (id: string) => isFiltering || !collapsed.has(id);

  const isSel = (kind: Selection["kind"], id?: string) =>
    selection.kind === kind &&
    (kind === "avant-propos" || ("id" in selection && selection.id === id));

  function handleDragEnd(e: DragEndEvent) {
    const { active, over } = e;
    if (!over || active.id === over.id) return;
    const activeId = String(active.id);
    // Déplacer un nœud change la composition de son ancien ET de son nouveau
    // conteneur → les deux chaînes d'ancêtres perdent la mention « piochée dans »
    // (le nœud déplacé, lui, reste fidèle à sa source et garde la sienne).
    const oldChain = chainIds(program.blocs, activeId).slice(1);
    const next = moveNode(program.blocs, activeId, String(over.id));
    if (!next) return;
    const newChain = chainIds(next, activeId).slice(1);
    onReorder(clearProvenanceOn(next, [...oldChain, ...newChain]));
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCenter}
      onDragEnd={handleDragEnd}
      modifiers={[restrictToVerticalAxis]}
    >
      <div className="mb-2 space-y-1.5 border-b border-trait pb-2">
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrer blocs, mesures…"
          className="w-full rounded border border-trait bg-creme-50 px-2.5 py-1 text-xs focus:border-encre focus:outline-none"
        />
        <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as "all" | MeasureStatus)}
            className="rounded border border-trait bg-surface px-1.5 py-0.5 text-[11px] text-encre-soft"
            aria-label="Filtrer par statut"
          >
            <option value="all">Tous statuts</option>
            <option value="a_chiffrer">À chiffrer</option>
            <option value="relecture">En relecture</option>
            <option value="redaction">En rédaction</option>
            <option value="validee">Validées</option>
            <option value="idee">Idées</option>
          </select>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={collapseAll}
              className="rounded border border-trait px-1.5 py-0.5 text-[10px] text-encre-muted hover:text-encre"
              title="Tout replier"
            >
              Replier
            </button>
            <button
              type="button"
              onClick={expandAll}
              className="rounded border border-trait px-1.5 py-0.5 text-[10px] text-encre-muted hover:text-encre"
              title="Tout déplier"
            >
              Déplier
            </button>
          </div>
        </div>
      </div>

      <div className="space-y-0.5 overflow-hidden">
        <Row
          depth={0}
          sortable={false}
          selected={isSel("avant-propos")}
          onSelect={() => onSelect({ kind: "avant-propos" })}
          icon="§"
          label="Avant-propos"
        />

        <SortableContext
          items={filteredBlocs.map((b) => b.id)}
          strategy={verticalListSortingStrategy}
        >
          {filteredBlocs.map((bloc) => (
            <div key={bloc.id}>
              <Row
                id={bloc.id}
                depth={0}
                selected={isSel("bloc", bloc.id)}
                onSelect={() => onSelect({ kind: "bloc", id: bloc.id })}
                icon="▮"
                label={`Bloc — ${bloc.title}${bloc.copiedFrom ? " ⧉" : ""}`}
                hasChildren={bloc.chapters.length > 0}
                open={isOpen(bloc.id)}
                onToggle={() => toggle(bloc.id)}
              />
              {isOpen(bloc.id) && (
                <SortableContext
                  items={bloc.chapters.map((c) => c.id)}
                  strategy={verticalListSortingStrategy}
                >
                  {bloc.chapters.map((chapter) => (
                    <div key={chapter.id}>
                      <Row
                        id={chapter.id}
                        depth={1}
                        selected={isSel("chapter", chapter.id)}
                        onSelect={() => onSelect({ kind: "chapter", id: chapter.id })}
                        icon="◇"
                        label={`Chap. ${chapter.title}${chapter.copiedFrom ? " ⧉" : ""}`}
                        hasChildren={chapter.intentions.length > 0}
                        open={isOpen(chapter.id)}
                        onToggle={() => toggle(chapter.id)}
                      />
                      {isOpen(chapter.id) && (
                        <SortableContext
                          items={chapter.intentions.map((i) => i.id)}
                          strategy={verticalListSortingStrategy}
                        >
                          {chapter.intentions.map((intention) => (
                            <div key={intention.id}>
                              <Row
                                id={intention.id}
                                depth={2}
                                selected={isSel("intention", intention.id)}
                                onSelect={() =>
                                  onSelect({ kind: "intention", id: intention.id })
                                }
                                icon="·"
                                label={`Intention — ${intention.title}${intention.copiedFrom ? " ⧉" : ""}`}
                                hasChildren={intention.measures.length > 0}
                                open={isOpen(intention.id)}
                                onToggle={() => toggle(intention.id)}
                              />
                              {isOpen(intention.id) && (
                                <SortableContext
                                  items={intention.measures.map((m) => m.id)}
                                  strategy={verticalListSortingStrategy}
                                >
                                  {intention.measures.map((m) => {
                                    const key = intention.keyMeasureId === m.id;
                                    const imported = Boolean(m.copiedFrom);
                                    return (
                                      <Row
                                        key={m.id}
                                        id={m.id}
                                        depth={3}
                                        selected={isSel("measure", m.id)}
                                        onSelect={() =>
                                          onSelect({ kind: "measure", id: m.id })
                                        }
                                        icon={
                                          <span
                                            className={key ? "text-or" : "text-encre-faint"}
                                          >
                                            {key ? "★" : imported ? "⧉" : "–"}
                                          </span>
                                        }
                                        label={`Mesure — ${m.title}`}
                                      />
                                    );
                                  })}
                                </SortableContext>
                              )}
                            </div>
                          ))}
                        </SortableContext>
                      )}
                    </div>
                  ))}
                </SortableContext>
              )}
            </div>
          ))}
        </SortableContext>
      </div>
    </DndContext>
  );
}

// Une ligne de l'arbre. `sortable=false` pour les nœuds non déplaçables
// (avant-propos). Structure : [chevron][poignée][libellé tronqué].
function Row({
  id,
  depth,
  selected,
  onSelect,
  icon,
  label,
  hasChildren,
  open,
  onToggle,
  sortable = true,
}: {
  id?: string;
  depth: number;
  selected: boolean;
  onSelect: () => void;
  icon: ReactNode;
  label: string;
  hasChildren?: boolean;
  open?: boolean;
  onToggle?: () => void;
  sortable?: boolean;
}) {
  const {
    setNodeRef,
    setActivatorNodeRef,
    attributes,
    listeners,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: id ?? "__static__", disabled: !sortable });
  const style = sortable
    ? {
        transform: CSS.Transform.toString(transform),
        transition,
        paddingLeft: depth * 14 + 4,
      }
    : { paddingLeft: depth * 14 + 4 };

  return (
    <div
      ref={sortable ? setNodeRef : undefined}
      style={style}
      className={`group flex min-w-0 items-center gap-0.5 rounded-md pr-1 ${
        sortable && isDragging ? "relative z-10 opacity-70 shadow-sm" : ""
      } ${selected ? "bg-creme-300" : "hover:bg-creme-100"}`}
    >
      {hasChildren ? (
        <button
          onClick={onToggle}
          className="w-4 shrink-0 text-xs text-encre-faint"
          aria-label={open ? "Replier" : "Déplier"}
        >
          {open ? "▾" : "▸"}
        </button>
      ) : (
        <span className="w-4 shrink-0" />
      )}

      {sortable ? (
        <button
          ref={setActivatorNodeRef}
          {...attributes}
          {...listeners}
          className="shrink-0 cursor-grab touch-none px-0.5 text-encre-ghost opacity-0 transition-opacity group-hover:opacity-100 active:cursor-grabbing"
          aria-label="Déplacer"
          title="Glisser pour réordonner"
        >
          ⠿
        </button>
      ) : (
        <span className="w-3 shrink-0" />
      )}

      <button
        onClick={onSelect}
        title={label}
        className={`min-w-0 flex-1 truncate py-1 text-left text-sm ${
          selected ? "font-medium text-encre" : "text-encre-soft"
        }`}
      >
        {typeof icon === "string" ? (
          <span className="mr-1 text-encre-faint">{icon}</span>
        ) : (
          <span className="mr-1">{icon}</span>
        )}
        {label}
      </button>
    </div>
  );
}
