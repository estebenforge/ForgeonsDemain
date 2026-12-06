import Link from "next/link";
import { notFound } from "next/navigation";
import { Editor } from "@/components/editor/Editor";
import { SiteHeader } from "@/components/SiteHeader";
import { getStore } from "@/lib/db";
import { canAccessEditor, currentUserId, roleFor } from "@/lib/auth/guards";
import { computeBudget, computeEcologie } from "@/lib/chiffrage";
import { formatMd } from "@/lib/format";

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

  // Indicateurs globaux de la barre du haut : issus du chiffrage d'ensemble
  // OFFICIEL (jamais l'addition des mesures indicatives).
  const budget = await store.getOfficialCosting(program.id, "budget");
  const eco = await store.getOfficialCosting(program.id, "ecologie");
  const soldeLabel =
    budget?.budget !== undefined
      ? formatMd(computeBudget(budget.budget.postes, budget.budget.hypotheses).solde)
      : "—";
  const nbCapitaux = eco?.ecologie
    ? Object.keys(computeEcologie(eco.ecologie.postes).capitaux).length
    : 4;

  return (
    <Editor
      program={program}
      soldeLabel={soldeLabel}
      nbCapitaux={nbCapitaux}
      role={role ?? "contributeur"}
      scopedBlocIds={scopedBlocIds}
    />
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
        <div className="text-3xl">🔒</div>
        <h1 className="mt-3 text-xl font-semibold">Édition réservée</h1>
        <p className="mt-2 text-sm text-encre-muted">
          Seuls le propriétaire et les collaborateurs de « {title} » peuvent modifier ce
          programme. Connectez-vous avec un compte disposant des droits, ou proposez une
          modification depuis la vue publique (à venir).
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
