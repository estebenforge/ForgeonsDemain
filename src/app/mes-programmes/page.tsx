import type { Metadata } from "next";
import Link from "next/link";
import { redirect } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { createProgramAction } from "@/app/actions";
import { currentUserId } from "@/lib/auth/guards";
import { canEditBudget, ROLE_LABELS } from "@/lib/permissions";
import { getStore } from "@/lib/db";
import { flattenMeasures } from "@/lib/derived";
import { normalizeVersion } from "@/lib/diff";
import type { Program, Role } from "@/types";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Mes programmes — Forgeons Demain",
  description: "Accédez à vos brouillons privés et à vos programmes publiés.",
};

function canOpenEditor(role: Role | null, isOwner: boolean): boolean {
  return (
    isOwner ||
    role === "proprietaire" ||
    role === "collaborateur" ||
    role === "referent"
  );
}

type ProgramItem = {
  program: Program;
  role: Role | null;
  isOwner: boolean;
  measuresCount: number;
};

function ProgramCard({ item }: { item: ProgramItem }) {
  const { program: p, role, isOwner, measuresCount } = item;
  const effectiveRole: Role = role ?? (isOwner ? "proprietaire" : "contributeur");
  const isPrivate = p.visibility === "prive";

  return (
    <div className="flex flex-wrap items-start justify-between gap-4 p-5">
      <div className="min-w-0 flex-1 space-y-1.5">
        <div className="flex flex-wrap items-center gap-2">
          <Link
            href={`/programme/${p.slug}`}
            className="text-base font-semibold hover:underline"
          >
            {p.title}
          </Link>
          <span
            className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${
              isPrivate
                ? "bg-creme-200 text-encre-soft"
                : "bg-verifie/15 text-verifie"
            }`}
          >
            {isPrivate ? "Brouillon privé" : "Public"}
          </span>
          <span className="rounded-full border border-trait px-2 py-0.5 text-[11px] text-encre-muted">
            {ROLE_LABELS[effectiveRole]}
          </span>
        </div>

        {p.resume && (
          <p className="line-clamp-2 text-sm text-encre-soft">{p.resume}</p>
        )}

        <div className="flex flex-wrap items-center gap-3 text-xs text-encre-muted">
          <span>
            {p.blocs.length} {p.blocs.length > 1 ? "blocs" : "bloc"}
          </span>
          <span>·</span>
          <span>
            {measuresCount} {measuresCount > 1 ? "mesures" : "mesure"}
          </span>
          <span>·</span>
          <span>v{normalizeVersion(p.version)}</span>
          {!isPrivate && (
            <>
              <span>·</span>
              <span>★ {p.stars}</span>
              <span>·</span>
              <span>{p.forks} fork{p.forks > 1 ? "s" : ""}</span>
            </>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Link href={`/programme/${p.slug}`} className="btn text-xs">
          Lire
        </Link>
        {canEditBudget(role) && !canOpenEditor(role, isOwner) && (
          <Link
            href={`/programme/${p.slug}/budget?draft=1`}
            className="btn btn-primary text-xs"
          >
            Gérer le budget
          </Link>
        )}
        {canOpenEditor(role, isOwner) && (
          <Link href={`/editeur/${p.id}`} className="btn btn-primary text-xs">
            Ouvrir l’éditeur
          </Link>
        )}
      </div>
    </div>
  );
}

export default async function MesProgrammesPage() {
  const userId = await currentUserId();
  if (!userId) {
    redirect("/connexion?next=/mes-programmes");
  }

  const store = getStore();
  const allPrograms = await store.listPrograms();

  const mine = (
    await Promise.all(
      allPrograms.map(async (program): Promise<ProgramItem | null> => {
        const role = await store.getRole(program.id, userId);
        const isOwner = program.ownerId === userId;
        if (!isOwner && role === null) return null;
        return {
          program,
          role,
          isOwner,
          measuresCount: flattenMeasures(program).length,
        };
      }),
    )
  ).filter((item): item is ProgramItem => item !== null);

  const privatePrograms = mine.filter((m) => m.program.visibility === "prive");
  const publicPrograms = mine.filter((m) => m.program.visibility === "public");

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl space-y-8 px-6 py-8">
        <header className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="label">Atelier personnel</div>
            <h1 className="mt-1 text-2xl font-semibold">Mes programmes</h1>
            <p className="mt-1 text-sm text-encre-muted">
              Retrouvez ici vos brouillons privés (invisibles sur Découvrir) et
              les programmes dont vous êtes membre.
            </p>
          </div>
          <form action={createProgramAction}>
            <button type="submit" className="btn btn-primary text-sm">
              + Nouveau programme
            </button>
          </form>
        </header>

        <section className="space-y-3">
          <div className="label">
            Brouillons privés ({privatePrograms.length})
          </div>
          <div className="card divide-y divide-trait">
            {privatePrograms.length === 0 ? (
              <p className="p-6 text-sm text-encre-muted">
                Aucun brouillon privé pour le moment.
              </p>
            ) : (
              privatePrograms.map((item) => (
                <ProgramCard key={item.program.id} item={item} />
              ))
            )}
          </div>
        </section>

        <section className="space-y-3">
          <div className="label">
            Programmes publiés ({publicPrograms.length})
          </div>
          <div className="card divide-y divide-trait">
            {publicPrograms.length === 0 ? (
              <p className="p-6 text-sm text-encre-muted">
                Aucun programme publié pour le moment.
              </p>
            ) : (
              publicPrograms.map((item) => (
                <ProgramCard key={item.program.id} item={item} />
              ))
            )}
          </div>
        </section>
      </main>
    </>
  );
}
