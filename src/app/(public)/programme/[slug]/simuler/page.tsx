import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { CitizenBudgetCreateForm } from "@/components/CitizenBudgetCreateForm";
import { getStore } from "@/lib/db";
import { currentUserId } from "@/lib/auth/guards";

export const dynamic = "force-dynamic";

// Écran « Chiffrer ce programme » — liste des simulations citoyennes + création.
// Accessible à tous en lecture ; la création exige d'être connecté.
export default async function SimulerPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const store = getStore();
  const program = await store.getProgramBySlug(slug);
  if (!program) notFound();

  const [budgets, userId] = await Promise.all([
    store.listCitizenBudgets(program.id),
    currentUserId(),
  ]);

  // Enrichir avec le rôle de l'utilisateur courant sur chaque simulation
  const withRole = userId
    ? await Promise.all(
        budgets.map(async (b) => ({
          ...b,
          myRole: await store.getCitizenBudgetRole(b.id, userId),
        })),
      )
    : budgets.map((b) => ({ ...b, myRole: null }));

  const myBudget = withRole.find((b) => b.myRole === "proprietaire");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-4xl px-6 py-8">
        {/* Breadcrumb */}
        <div className="label mb-1">
          <Link href={`/programme/${slug}`} className="hover:underline">
            {program.title}
          </Link>{" "}
          / Chiffrer ce programme
        </div>
        <h1 className="text-2xl font-semibold">Simulations citoyennes</h1>
        <p className="mt-2 max-w-2xl text-sm text-encre-muted">
          Chaque citoyen peut créer sa propre évaluation de ce programme — budget
          alternatif mesure par mesure, notation écologique (+++ à ---). Les simulations
          sont publiques et indépendantes du programme officiel.
        </p>

        {/* Ma simulation (accès rapide) */}
        {myBudget && (
          <div className="mt-6 rounded-card border border-verifie/40 bg-verifie/5 p-4">
            <div className="label text-verifie">Ma simulation</div>
            <div className="mt-1 font-medium">{myBudget.title}</div>
            <div className="mt-3">
              <Link
                href={`/programme/${slug}/simuler/${myBudget.id}`}
                className="btn btn-primary px-4 py-2 text-sm"
              >
                Ouvrir ma simulation →
              </Link>
            </div>
          </div>
        )}

        {/* Créer une nouvelle simulation */}
        {!myBudget && (
          <div className="mt-6">
            <CitizenBudgetCreateForm
              programId={program.id}
              programSlug={slug}
              loggedIn={!!userId}
            />
          </div>
        )}

        {/* Liste des simulations existantes */}
        <div className="mt-8">
          <div className="label mb-3">
            {budgets.length} simulation{budgets.length !== 1 ? "s" : ""} publiée
            {budgets.length !== 1 ? "s" : ""}
          </div>
          {budgets.length === 0 ? (
            <p className="text-sm text-encre-muted">
              Aucune simulation pour l&apos;instant. Soyez le premier à chiffrer ce programme.
            </p>
          ) : (
            <div className="space-y-3">
              {withRole.map((b) => (
                <Link
                  key={b.id}
                  href={`/programme/${slug}/simuler/${b.id}`}
                  className="block rounded-card border border-trait bg-surface p-4 hover:border-encre-muted transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="font-medium">{b.title}</div>
                      {b.description && (
                        <p className="mt-0.5 text-sm text-encre-muted line-clamp-2">
                          {b.description}
                        </p>
                      )}
                      <div className="mt-1 text-xs text-encre-ghost">
                        {new Date(b.createdAt).toLocaleDateString("fr-FR")} ·{" "}
                        {Object.keys(b.overrides).length} mesure
                        {Object.keys(b.overrides).length !== 1 ? "s" : ""} évaluée
                        {Object.keys(b.overrides).length !== 1 ? "s" : ""}
                      </div>
                    </div>
                    {b.myRole && (
                      <span className="shrink-0 rounded-full border border-verifie/40 bg-verifie/10 px-2 py-0.5 text-xs text-verifie">
                        {b.myRole === "proprietaire" ? "La mienne" : "Contributeur"}
                      </span>
                    )}
                  </div>
                </Link>
              ))}
            </div>
          )}
        </div>
      </main>
    </>
  );
}
