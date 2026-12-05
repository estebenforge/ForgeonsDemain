import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { CitizenBudgetEditor } from "@/components/CitizenBudgetEditor";
import { getStore } from "@/lib/db";
import { currentUserId } from "@/lib/auth/guards";
import { flattenMeasures } from "@/lib/derived";
import { DEFAULT_MACRO } from "@/lib/chiffrage/macro";

export const dynamic = "force-dynamic";

export default async function CitizenBudgetPage({
  params,
}: {
  params: Promise<{ slug: string; budgetId: string }>;
}) {
  const { slug, budgetId } = await params;
  const store = getStore();

  const [program, budget, userId] = await Promise.all([
    store.getProgramBySlug(slug),
    store.getCitizenBudget(budgetId),
    currentUserId(),
  ]);

  if (!program || !budget || budget.programSlug !== slug) notFound();

  const myRole = userId ? await store.getCitizenBudgetRole(budgetId, userId) : null;
  const members = myRole === "proprietaire"
    ? await store.listCitizenBudgetMembers(budgetId)
    : [];

  const allUsers = myRole === "proprietaire" ? await store.listUsers() : [];

  const measures = flattenMeasures(program);

  return (
    <>
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 py-8">
        {/* Breadcrumb */}
        <div className="label mb-1">
          <Link href={`/programme/${slug}`} className="hover:underline">
            {program.title}
          </Link>{" "}
          /{" "}
          <Link href={`/programme/${slug}/simuler`} className="hover:underline">
            Simulations citoyennes
          </Link>{" "}
          / {budget.title}
        </div>

        <CitizenBudgetEditor
          budget={budget}
          program={{ id: program.id, title: program.title, slug: program.slug }}
          measures={measures}
          programMacro={program.macroBudget ?? DEFAULT_MACRO}
          myRole={myRole}
          members={members}
          allUsers={allUsers.map((u) => ({ id: u.id, name: u.name, email: u.email ?? "" }))}
        />
      </main>
    </>
  );
}
