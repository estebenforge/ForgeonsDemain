import type { ProgramGovernance, PropositionVote } from "@/types";

export const DEFAULT_GOVERNANCE: ProgramGovernance = {
  voteMode: "COUNT",
  voteThresholdCount: 10,
  voteThresholdPercent: 60,
  voteMinVoters: null,
  voteDurationDays: null,
  propositionsPolicy: "membres_uniquement",
};

export interface VoteStatusEvaluation {
  oui: number;
  non: number;
  total: number;
  percentOui: number;
  quorumRequired: number;
  quorumMet: boolean;
  thresholdMet: boolean;
  expired: boolean;
  /** Progression normalisée 0..100 vers le seuil configuré. */
  progressPercent: number;
  /** Résumé lisible en français (ex. « 7 / 10 pour » ou « 68 % pour (seuil 60 %) »). */
  summaryLabel: string;
}

/**
 * Évalue de manière déterministe l'avancement d'un vote contre les règles du programme.
 * Ne fusionne JAMAIS automatiquement : indique seulement si le seuil humain d'adoption est atteint.
 */
export function evaluateVoteStatus(
  votes: readonly Pick<PropositionVote, "vote">[],
  governance?: Partial<ProgramGovernance> | null,
  voteClosesAt?: string | Date | null,
  now: Date = new Date(),
): VoteStatusEvaluation {
  const rules: ProgramGovernance = {
    ...DEFAULT_GOVERNANCE,
    ...(governance ?? {}),
  };

  let oui = 0;
  let non = 0;
  for (const v of votes) {
    if (v.vote === "oui") oui++;
    else if (v.vote === "non") non++;
  }
  const total = oui + non;
  const percentOui = total === 0 ? 0 : Math.round((oui / total) * 100);

  const quorumRequired =
    rules.voteMinVoters && rules.voteMinVoters > 0 ? rules.voteMinVoters : 0;
  const quorumMet = total >= quorumRequired;

  const closesDate =
    voteClosesAt instanceof Date
      ? voteClosesAt
      : typeof voteClosesAt === "string" && voteClosesAt
        ? new Date(voteClosesAt)
        : null;
  const expired =
    closesDate !== null && !Number.isNaN(closesDate.getTime())
      ? now.getTime() > closesDate.getTime()
      : false;

  if (rules.voteMode === "PERCENT") {
    const targetPct = Math.max(1, Math.min(100, rules.voteThresholdPercent));
    const thresholdMet = total > 0 && quorumMet && percentOui >= targetPct;
    const progressPercent = Math.min(
      100,
      Math.round((percentOui / targetPct) * 100),
    );
    const quorumText =
      quorumRequired > 0 ? ` · ${total}/${quorumRequired} votants` : "";
    const summaryLabel = `${percentOui} % pour (seuil ${targetPct} %${quorumText})`;
    return {
      oui,
      non,
      total,
      percentOui,
      quorumRequired,
      quorumMet,
      thresholdMet,
      expired,
      progressPercent,
      summaryLabel,
    };
  }

  // Mode COUNT (nombre fixe de votes « Pour »)
  const targetCount = Math.max(1, rules.voteThresholdCount);
  const thresholdMet = quorumMet && oui >= targetCount;
  const progressPercent = Math.min(100, Math.round((oui / targetCount) * 100));
  const quorumText =
    quorumRequired > 0 && !quorumMet
      ? ` (min. ${quorumRequired} votants)`
      : "";
  const summaryLabel = `${oui} / ${targetCount} pour${quorumText}`;
  return {
    oui,
    non,
    total,
    percentOui,
    quorumRequired,
    quorumMet,
    thresholdMet,
    expired,
    progressPercent,
    summaryLabel,
  };
}
