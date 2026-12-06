import { describe, expect, it } from "vitest";
import { evaluateVoteStatus } from "@/lib/votes";

describe("Moteur de vote à seuil simple (evaluateVoteStatus)", () => {
  it("évalue correctement le mode COUNT (nombre fixe de Pour)", () => {
    const votes = [{ vote: "oui" as const }, { vote: "oui" as const }, { vote: "non" as const }];
    const res = evaluateVoteStatus(votes, {
      voteMode: "COUNT",
      voteThresholdCount: 3,
      voteThresholdPercent: 60,
    });
    expect(res.oui).toBe(2);
    expect(res.non).toBe(1);
    expect(res.total).toBe(3);
    expect(res.thresholdMet).toBe(false);
    expect(res.progressPercent).toBe(67);

    const resReached = evaluateVoteStatus(
      [...votes, { vote: "oui" as const }],
      { voteMode: "COUNT", voteThresholdCount: 3 },
    );
    expect(resReached.thresholdMet).toBe(true);
    expect(resReached.progressPercent).toBe(100);
  });

  it("évalue correctement le mode PERCENT avec et sans quorum (voteMinVoters)", () => {
    const votes = [
      { vote: "oui" as const },
      { vote: "oui" as const },
      { vote: "non" as const },
    ]; // 67 % oui, 3 votants

    // Sans quorum : 67 % >= 60 % → seuil atteint
    const noQuorum = evaluateVoteStatus(votes, {
      voteMode: "PERCENT",
      voteThresholdPercent: 60,
      voteMinVoters: null,
    });
    expect(noQuorum.percentOui).toBe(67);
    expect(noQuorum.quorumMet).toBe(true);
    expect(noQuorum.thresholdMet).toBe(true);

    // Avec quorum de 5 votants : 3 < 5 → seuil NON atteint
    const withQuorum = evaluateVoteStatus(votes, {
      voteMode: "PERCENT",
      voteThresholdPercent: 60,
      voteMinVoters: 5,
    });
    expect(withQuorum.quorumMet).toBe(false);
    expect(withQuorum.thresholdMet).toBe(false);
  });

  it("ne déclare jamais le seuil atteint avec 0 vote", () => {
    const res = evaluateVoteStatus([], {
      voteMode: "PERCENT",
      voteThresholdPercent: 50,
    });
    expect(res.total).toBe(0);
    expect(res.percentOui).toBe(0);
    expect(res.thresholdMet).toBe(false);
  });

  it("détecte correctement l'expiration d'un vote (voteClosesAt)", () => {
    const now = new Date("2026-12-10T12:00:00Z");
    const past = evaluateVoteStatus([], {}, "2026-12-09T12:00:00Z", now);
    const future = evaluateVoteStatus([], {}, "2026-12-12T12:00:00Z", now);
    expect(past.expired).toBe(true);
    expect(future.expired).toBe(false);
  });
});
