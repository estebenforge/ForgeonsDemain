import { getPrisma } from "../src/lib/db/prisma/client";
import { PrismaStore } from "../src/lib/db/prisma/store";
import {
  COSTINGS,
  EVALUATIONS,
  MEMBERSHIPS,
  PROGRAMS,
  PROPOSITIONS,
  SIMULATIONS,
  USERS,
} from "../src/lib/db/seed";

async function main() {
  const prisma = getPrisma();
  const store = new PrismaStore();

  const existing = await prisma.program.count();
  if (existing > 0) {
    console.log(`db_politique contient déjà ${existing} programme(s) — seed ignoré.`);
    return;
  }

  for (const u of USERS) {
    await prisma.user.upsert({
      where: { id: u.id },
      create: {
        id: u.id,
        name: u.name,
        email: u.email ?? null,
        badge: u.badge,
        verified: u.verified,
      },
      update: {},
    });
  }

  for (const p of PROGRAMS) {
    await store.createProgram(p, p.ownerId);
    const progCostings = COSTINGS.filter((c) => c.programId === p.id);
    const progSims = SIMULATIONS.filter((s) => s.programId === p.id);
    const progEvals = EVALUATIONS.filter((e) => e.programId === p.id);
    await prisma.program.update({
      where: { id: p.id },
      data: {
        legacyCostings: JSON.parse(JSON.stringify(progCostings)),
        legacySimulations: JSON.parse(JSON.stringify(progSims)),
        legacyEvaluations: JSON.parse(JSON.stringify(progEvals)),
      },
    });
  }

  for (const m of MEMBERSHIPS) {
    await store.setMemberRole(m.programId, m.userId, m.role);
  }

  for (const pr of PROPOSITIONS) {
    await store.createProposition({
      id: pr.id,
      programId: pr.programId,
      kind: pr.kind,
      targetLabel: pr.targetLabel,
      authorId: pr.authorId,
      state: pr.state,
      createdLabel: pr.createdLabel,
      avant: pr.avant,
      apres: pr.apres,
      impact: pr.impact,
      attestations: pr.attestations,
      stars: pr.stars,
      payload: pr.payload,
    });
  }

  const [uCount, pCount, bCount, mCount, prCount] = await Promise.all([
    prisma.user.count(),
    prisma.program.count(),
    prisma.bloc.count(),
    prisma.measure.count(),
    prisma.proposition.count(),
  ]);
  console.log(
    `Seed PostgreSQL terminé : ${uCount} users, ${pCount} programmes, ${bCount} blocs, ${mCount} mesures, ${prCount} propositions.`,
  );
}

main()
  .catch((err) => {
    console.error("Erreur seed PostgreSQL :", err);
    process.exit(1);
  })
  .finally(async () => {
    await getPrisma().$disconnect();
  });
