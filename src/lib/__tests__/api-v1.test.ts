process.env.DB_DRIVER = "memory";

import { describe, expect, it } from "vitest";
import { generateApiToken, hashApiToken } from "@/lib/api/auth";
import { getStore } from "@/lib/db";
import { GET as getCatalog } from "@/app/api/v1/route";
import { GET as getMe } from "@/app/api/v1/me/route";
import {
  GET as listPrograms,
  POST as createProgram,
} from "@/app/api/v1/programs/route";
import {
  DELETE as deleteProgram,
  GET as getProgram,
  PATCH as patchProgram,
} from "@/app/api/v1/programs/[id]/route";
import { POST as createBloc } from "@/app/api/v1/programs/[id]/blocs/route";
import { DELETE as deleteBloc } from "@/app/api/v1/programs/[id]/blocs/[blocId]/route";
import { POST as createChapter } from "@/app/api/v1/programs/[id]/blocs/[blocId]/chapters/route";
import { POST as createIntention } from "@/app/api/v1/programs/[id]/chapters/[chapterId]/intentions/route";
import { POST as createMeasure } from "@/app/api/v1/programs/[id]/intentions/[intentionId]/measures/route";
import {
  DELETE as deleteMeasure,
  PATCH as patchMeasure,
} from "@/app/api/v1/programs/[id]/measures/[measureId]/route";
import { POST as createProposition } from "@/app/api/v1/programs/[id]/propositions/route";
import {
  GET as listVersions,
  POST as commitVersion,
} from "@/app/api/v1/programs/[id]/versions/route";

function authReq(url: string, token: string, init?: RequestInit): Request {
  return new Request(url, {
    ...init,
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
      ...(init?.headers ?? {}),
    },
  });
}

describe("REST API v1 — Clés API & rédaction de programme", () => {
  it("expose le catalogue auto-documenté sur GET /api/v1", async () => {
    const res = await getCatalog();
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.version).toBe("v1");
    expect(Array.isArray(json.endpoints)).toBe(true);
    expect(json.endpoints.length).toBeGreaterThan(10);
  });

  it("refuse les appels sans jeton ou avec un jeton révoqué/expiré", async () => {
    const store = getStore();
    const user = await store.upsertEmailUser(`api-rev-${Date.now()}@exemple.fr`);

    // Sans header → 401
    const noAuth = await getMe(new Request("http://localhost/api/v1/me"));
    expect(noAuth.status).toBe(401);

    // Jeton valide → 200 puis révoqué → 401
    const tok = generateApiToken();
    expect(tok.rawToken.startsWith("fd_live_")).toBe(true);
    expect(hashApiToken(tok.rawToken)).toBe(tok.tokenHash);
    const rec = await store.createApiToken({
      userId: user.id,
      name: "Test",
      prefix: tok.prefix,
      tokenHash: tok.tokenHash,
    });

    const okRes = await getMe(authReq("http://localhost/api/v1/me", tok.rawToken));
    expect(okRes.status).toBe(200);

    // En-tête alternatif X-API-Key (compatible avec HTTP Basic Auth en amont)
    const xApiKeyRes = await getMe(
      new Request("http://localhost/api/v1/me", {
        headers: {
          Authorization: "Basic dXNlcjpwYXNz",
          "X-API-Key": tok.rawToken,
        },
      }),
    );
    expect(xApiKeyRes.status).toBe(200);

    await store.revokeApiToken(rec.id, user.id);
    const revokedRes = await getMe(
      authReq("http://localhost/api/v1/me", tok.rawToken),
    );
    expect(revokedRes.status).toBe(401);

    // Jeton expiré → 401
    const expired = generateApiToken();
    await store.createApiToken({
      userId: user.id,
      name: "Expiré",
      prefix: expired.prefix,
      tokenHash: expired.tokenHash,
      expiresAt: new Date(Date.now() - 5000),
    });
    const expRes = await getMe(
      authReq("http://localhost/api/v1/me", expired.rawToken),
    );
    expect(expRes.status).toBe(401);
  });

  it("permet de rédiger un programme complet via REST API et isole les brouillons privés", async () => {
    const store = getStore();
    const owner = await store.upsertEmailUser(`api-owner-${Date.now()}@exemple.fr`);
    const stranger = await store.upsertEmailUser(`api-stranger-${Date.now()}@exemple.fr`);

    const ownerTok = generateApiToken();
    await store.createApiToken({
      userId: owner.id,
      name: "Agent IA",
      prefix: ownerTok.prefix,
      tokenHash: ownerTok.tokenHash,
    });
    const strangerTok = generateApiToken();
    await store.createApiToken({
      userId: stranger.id,
      name: "Autre",
      prefix: strangerTok.prefix,
      tokenHash: strangerTok.tokenHash,
    });

    // 1. Création d'un programme privé
    const createRes = await createProgram(
      authReq("http://localhost/api/v1/programs", ownerTok.rawToken, {
        method: "POST",
        body: JSON.stringify({
          title: "Programme Pilote API",
          resume: "Rédigé avec assistance IA.",
          avantPropos: "Notre cap pour 2027.",
        }),
      }),
    );
    expect(createRes.status).toBe(201);
    const { program } = await createRes.json();
    expect(program.visibility).toBe("prive");

    // 2. Isolation stricte : un tiers ne voit pas le programme privé (404)
    const strangerGet = await getProgram(
      authReq(`http://localhost/api/v1/programs/${program.id}`, strangerTok.rawToken),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(strangerGet.status).toBe(404);

    // 3. Liste ?mine=1 pour le propriétaire
    const listRes = await listPrograms(
      authReq("http://localhost/api/v1/programs?mine=1", ownerTok.rawToken),
    );
    expect(listRes.status).toBe(200);
    const listJson = await listRes.json();
    expect(listJson.programs.some((p: { id: string }) => p.id === program.id)).toBe(true);

    // 4. Mise à jour avant-propos
    const patchRes = await patchProgram(
      authReq(`http://localhost/api/v1/programs/${program.id}`, ownerTok.rawToken, {
        method: "PATCH",
        body: JSON.stringify({ avantPropos: "Avant-propos enrichi." }),
      }),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(patchRes.status).toBe(200);

    // 5. Ajout Bloc -> Chapitre -> Intention -> Mesure -> Patch Mesure
    const blocRes = await createBloc(
      authReq(`http://localhost/api/v1/programs/${program.id}/blocs`, ownerTok.rawToken, {
        method: "POST",
        body: JSON.stringify({ title: "Énergie & Climat" }),
      }),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(blocRes.status).toBe(201);
    const { bloc } = await blocRes.json();

    const chapRes = await createChapter(
      authReq(
        `http://localhost/api/v1/programs/${program.id}/blocs/${bloc.id}/chapters`,
        ownerTok.rawToken,
        {
          method: "POST",
          body: JSON.stringify({ title: "Rénovation thermique" }),
        },
      ),
      { params: Promise.resolve({ id: program.id, blocId: bloc.id }) },
    );
    expect(chapRes.status).toBe(201);
    const { chapter } = await chapRes.json();

    const intRes = await createIntention(
      authReq(
        `http://localhost/api/v1/programs/${program.id}/chapters/${chapter.id}/intentions`,
        ownerTok.rawToken,
        {
          method: "POST",
          body: JSON.stringify({
            title: "Éradiquer les passoires thermiques",
            sens: "Réduire la précarité énergétique et les émissions de CO2.",
          }),
        },
      ),
      { params: Promise.resolve({ id: program.id, chapterId: chapter.id }) },
    );
    expect(intRes.status).toBe(201);
    const { intention } = await intRes.json();

    const measRes = await createMeasure(
      authReq(
        `http://localhost/api/v1/programs/${program.id}/intentions/${intention.id}/measures`,
        ownerTok.rawToken,
        {
          method: "POST",
          body: JSON.stringify({
            title: "Prêt à taux zéro universel pour la rénovation globale",
            body: "Financement garanti par l'État pour les ménages modestes.",
            status: "a_chiffrer",
          }),
        },
      ),
      { params: Promise.resolve({ id: program.id, intentionId: intention.id }) },
    );
    expect(measRes.status).toBe(201);
    const { measure } = await measRes.json();

    const patchMeasRes = await patchMeasure(
      authReq(
        `http://localhost/api/v1/programs/${program.id}/measures/${measure.id}`,
        ownerTok.rawToken,
        {
          method: "PATCH",
          body: JSON.stringify({
            sources: [{ label: "ADEME 2026", url: "https://www.ademe.fr/" }],
          }),
        },
      ),
      { params: Promise.resolve({ id: program.id, measureId: measure.id }) },
    );
    expect(patchMeasRes.status).toBe(200);

    // 6. Soumettre une proposition (jamais fusionnée automatiquement)
    const propRes = await createProposition(
      authReq(
        `http://localhost/api/v1/programs/${program.id}/propositions`,
        ownerTok.rawToken,
        {
          method: "POST",
          body: JSON.stringify({
            kind: "modifier-sens",
            intentionId: intention.id,
            sens: "Réduire durablement les factures de chauffage et les émissions.",
          }),
        },
      ),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(propRes.status).toBe(201);
    const { proposition } = await propRes.json();
    expect(proposition.state).toBe("proposee");

    // 7. Lecture complète par slug
    const fullRes = await getProgram(
      authReq(`http://localhost/api/v1/programs/${program.slug}`, ownerTok.rawToken),
      { params: Promise.resolve({ id: program.slug }) },
    );
    expect(fullRes.status).toBe(200);
    const fullJson = await fullRes.json();
    expect(fullJson.program.blocs).toHaveLength(1);
    expect(fullJson.program.blocs[0].chapters[0].intentions[0].measures[0].title).toBe(
      "Prêt à taux zéro universel pour la rénovation globale",
    );
    expect(fullJson.chiffrageV2).toBeDefined();

    // 8. Commit version, suppression mesure/bloc, nouveau commit, puis suppression programme
    const v1Res = await commitVersion(
      authReq(`http://localhost/api/v1/programs/${program.id}/versions`, ownerTok.rawToken, {
        method: "POST",
        body: JSON.stringify({ message: "Snapshot initial" }),
      }),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(v1Res.status).toBe(201);

    const delMeasRes = await deleteMeasure(
      authReq(
        `http://localhost/api/v1/programs/${program.id}/measures/${measure.id}`,
        ownerTok.rawToken,
        { method: "DELETE" },
      ),
      { params: Promise.resolve({ id: program.id, measureId: measure.id }) },
    );
    expect(delMeasRes.status).toBe(200);

    const delBlocRes = await deleteBloc(
      authReq(
        `http://localhost/api/v1/programs/${program.id}/blocs/${bloc.id}`,
        ownerTok.rawToken,
        { method: "DELETE" },
      ),
      { params: Promise.resolve({ id: program.id, blocId: bloc.id }) },
    );
    expect(delBlocRes.status).toBe(200);

    const v2Res = await commitVersion(
      authReq(`http://localhost/api/v1/programs/${program.id}/versions`, ownerTok.rawToken, {
        method: "POST",
        body: JSON.stringify({ message: "Après nettoyage" }),
      }),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(v2Res.status).toBe(201);

    const versionsRes = await listVersions(
      authReq(`http://localhost/api/v1/programs/${program.id}/versions`, ownerTok.rawToken),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(versionsRes.status).toBe(200);
    const versionsJson = await versionsRes.json();
    expect(versionsJson.versions.length).toBeGreaterThanOrEqual(2);

    // Un tiers ne peut pas supprimer le programme
    const strangerDel = await deleteProgram(
      authReq(`http://localhost/api/v1/programs/${program.id}`, strangerTok.rawToken, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(strangerDel.status).toBe(404);

    // Le propriétaire peut supprimer le programme
    const ownerDel = await deleteProgram(
      authReq(`http://localhost/api/v1/programs/${program.id}`, ownerTok.rawToken, {
        method: "DELETE",
      }),
      { params: Promise.resolve({ id: program.id }) },
    );
    expect(ownerDel.status).toBe(200);
  });
});
