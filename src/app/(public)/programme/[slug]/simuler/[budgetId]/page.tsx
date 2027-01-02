import Link from "next/link";
import { notFound } from "next/navigation";
import { SiteHeader } from "@/components/SiteHeader";
import { ProgramHeader } from "@/components/ProgramHeader";
import { CitizenBudgetEditor } from "@/components/CitizenBudgetEditor";
import { getStore } from "@/lib/db";
import { requireProgramReadBySlug } from "@/lib/auth/guards";
import { resolvePublishedProgram } from "@/lib/published";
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

  const [{ program: rawProgram, role, userId }, budget] = await Promise.all([
    requireProgramReadBySlug(slug),
    store.getCitizenBudget(budgetId),
  ]);

  if (!budget || budget.programId !== rawProgram.id) notFound();
  const program = await resolvePublishedProgram(rawProgram);

  const myRole = userId ? await store.getCitizenBudgetRole(budgetId, userId) : null;
  const members =
    myRole === "proprietaire"
      ? await store.listCitizenBudgetMembers(budgetId)
      : [];

  // Ne jamais exposer store.listUsers() (fuite PII) : résoudre uniquement les membres actuels sans e-mail
  const memberUsers =
    members.length > 0
      ? (
          await Promise.all(
            members.map(async (m) => {
              const u = await store.getUser(m.userId);
              return u ? { id: u.id, name: u.name, email: "" } : null;
            }),
          )
        ).filter((u): u is { id: string; name: string; email: string } => u !== null)
      : [];

  const measures = flattenMeasures(program);

  return (
    <>
      <SiteHeader />
      <ProgramHeader
        program={program}
        active="simuler"
        role={role}
        subCrumb={{
          backHref: `/programme/${slug}/simuler`,
          backLabel: "Simulations",
          label: budget.title,
        }}
      />
      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6">
        <div className="mb-3">
          <Link
            href={`/programme/${slug}/simuler`}
            className="text-xs text-encre-muted hover:text-encre hover:underline"
          >
            ← Retour aux simulations citoyennes
          </Link>
        </div>

        <CitizenBudgetEditor
          budget={budget}
          program={{ id: program.id, title: program.title, slug: program.slug }}
          measures={measures}
          programMacro={program.macroBudget ?? DEFAULT_MACRO}
          myRole={myRole}
          members={members}
          allUsers={memberUsers}
        />
      </main>
    </>
  );
}
