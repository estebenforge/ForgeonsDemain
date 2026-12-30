import Link from "next/link";
import { notFound } from "next/navigation";
import { Editor } from "@/components/editor/Editor";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { canAccessEditor, currentUserId, roleFor } from "@/lib/auth/guards";
import {
  computeBudgetV2,
  formatSignedEur,
  macroLegacyToV2,
  programToCostingInputsV2,
} from "@/lib/chiffrage/v2";

// L'éditeur est une surface d'écriture : rendu dynamique (relit la source de
// vérité à chaque chargement) et protégé (propriétaire/collaborateur seulement).
export const dynamic = "force-dynamic";

// Écran 01 / 01b — Éditeur de programme (cœur du MVP).
export default async function EditeurPage({
  params,
}: {
  params: Promise<{ programId: string }>;
}) {
  const { programId } = await params;
  const store = getStore();
  const program = await store.getProgramById(programId);
  if (!program) notFound();

  // Contrôle d'accès : propriétaire, collaborateur ou référent de bloc.
  const role = await roleFor(program.id);
  if (!canAccessEditor(role)) {
    if (program.visibility === "prive" && !role) notFound();
    return <AccesRefuse slug={program.slug} programId={program.id} title={program.title} />;
  }
  const uid = await currentUserId();
  const scopedBlocIds =
    role === "referent" && uid
      ? await store.getUserScopedBlocIds(program.id, uid)
      : [];

  // Indicateurs globaux v2 (calculés en direct depuis le moteur v2 — zéro score unique)
  const inputsV2 = programToCostingInputsV2(program);
  const budgetV2 = computeBudgetV2(inputsV2, macroLegacyToV2(program.macroBudget));
  const soldeLabel =
    budgetV2.coverage.estimatedCount > 0
      ? `${formatSignedEur(budgetV2.measuresNetBalance.annualizedAvgEur)}/an`
      : "À chiffrer";
  const nbCapitaux = 6;

  return (
    <>
      <SiteHeader />
      <Editor
        program={program}
        soldeLabel={soldeLabel}
        nbCapitaux={nbCapitaux}
        role={role ?? "contributeur"}
        scopedBlocIds={scopedBlocIds}
      />
    </>
  );
}

function AccesRefuse({
  slug,
  programId,
  title,
}: {
  slug: string;
  programId: string;
  title: string;
}) {
  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-lg px-6 py-16 text-center">
        <div className="label">Accès restreint</div>
        <h1 className="mt-2 text-xl font-semibold">Édition réservée</h1>
        <p className="mt-2 text-sm text-encre-muted">
          Seuls le propriétaire, les collaborateurs et les référents de bloc de « {title} »
          peuvent modifier le texte de ce programme. Pour travailler sur le chiffrage uniquement,
          utilisez la page Budget ou créez une simulation citoyenne.
        </p>
        <div className="mt-6 flex justify-center gap-2">
          <Link
            href={`/connexion?next=/editeur/${programId}`}
            className="btn btn-primary"
          >
            Se connecter
          </Link>
          <Link href={`/programme/${slug}`} className="btn">
            Voir la version publique
          </Link>
        </div>
      </main>
    </>
  );
}
