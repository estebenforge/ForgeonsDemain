import { getStore } from "@/lib/db";
import type { Program } from "@/types";

/**
 * Résout la vue d'un programme à afficher au public :
 * - si le programme possède une révision publiée (`publishedVersionId`) et que
 *   le brouillon n'est pas explicitement autorisé, retourne le snapshot publié ;
 * - sinon retourne le programme courant (brouillon éditeur / prévisualisation).
 *
 * Garantit le principe non négociable #2 (`CLAUDE.md`) sur toutes les pages publiques.
 */
export async function resolvePublishedProgram(
  program: Program,
  opts?: { allowDraft?: boolean },
): Promise<Program> {
  if (opts?.allowDraft || !program.publishedVersionId) return program;
  const snapshot = await getStore().getVersion(program.publishedVersionId);
  if (!snapshot) return program;
  return {
    ...program,
    version: snapshot.version,
    blocs: snapshot.blocs,
    avantPropos: snapshot.avantPropos,
    macroBudget: snapshot.macroBudget ?? program.macroBudget,
  };
}
