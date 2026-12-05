import type { Bloc } from "@/types";

// Vue lecture seule compacte d'une arborescence de blocs — utilisée pour afficher
// une version historique sans interaction. Pas de client, pas de modal.
export function ProgramBlocsReadOnly({
  blocs,
}: {
  blocs: Bloc[];
  slug?: string;
}) {
  if (blocs.length === 0) {
    return <p className="text-sm text-encre-muted">Programme vide.</p>;
  }

  return (
    <div className="space-y-6">
      {blocs.map((bloc) => (
        <div key={bloc.id} className="card overflow-hidden">
          <div className="border-b border-trait bg-creme-100 px-4 py-3">
            <span className="label text-[10px]">Bloc</span>
            <h3 className="mt-0.5 font-semibold">{bloc.title}</h3>
            {bloc.intro && <p className="mt-1 text-xs text-encre-soft">{bloc.intro}</p>}
          </div>
          <div className="divide-y divide-trait">
            {bloc.chapters.map((chapter) => (
              <div key={chapter.id} className="px-4 py-3">
                <div className="label text-[10px] text-encre-muted">Chapitre</div>
                <div className="font-medium text-sm">{chapter.title}</div>
                <div className="mt-2 space-y-2">
                  {chapter.intentions.map((intention) => (
                    <div key={intention.id} className="ml-3">
                      <div className="label text-[10px] text-encre-ghost">Intention</div>
                      <div className="text-sm text-encre-soft">{intention.title}</div>
                      <ul className="mt-1 ml-3 space-y-1">
                        {intention.measures.map((measure) => (
                          <li key={measure.id} className="flex items-start gap-1.5 text-xs">
                            {intention.keyMeasureId === measure.id && (
                              <span className="mt-px shrink-0 text-or">★</span>
                            )}
                            <span className={intention.keyMeasureId === measure.id ? "font-medium" : ""}>
                              {measure.title}
                            </span>
                          </li>
                        ))}
                        {intention.measures.length === 0 && (
                          <li className="text-xs text-encre-ghost italic">Aucune mesure</li>
                        )}
                      </ul>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            {bloc.chapters.length === 0 && (
              <div className="px-4 py-2 text-xs text-encre-ghost italic">Bloc vide</div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
