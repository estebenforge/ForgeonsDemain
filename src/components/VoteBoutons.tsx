"use client";

import { useState, useTransition } from "react";
import type { VoteValue } from "@/types";
import { castVoteAction } from "@/app/(public)/programme/[slug]/propositions/actions";

export function VoteBoutons({
  propositionId,
  programId,
  slug,
  initialOui,
  initialNon,
  initialMyVote,
  isMember,
}: {
  propositionId: string;
  programId: string;
  slug: string;
  initialOui: number;
  initialNon: number;
  initialMyVote: VoteValue | null;
  isMember: boolean;
}) {
  const [oui, setOui] = useState(initialOui);
  const [non, setNon] = useState(initialNon);
  const [myVote, setMyVote] = useState<VoteValue | null>(initialMyVote);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  const total = oui + non;

  function vote(v: VoteValue) {
    if (!isMember) return;
    startTransition(async () => {
      const res = await castVoteAction({ propositionId, programId, slug, vote: v });
      if ("error" in res) {
        setError(res.error);
        return;
      }
      setOui(res.oui);
      setNon(res.non);
      setMyVote(res.myVote);
      setError("");
    });
  }

  const ouiPct = total > 0 ? Math.round((oui / total) * 100) : 0;
  const nonPct = total > 0 ? 100 - ouiPct : 0;

  return (
    <div className="space-y-3">
      {/* Boutons */}
      <div className="flex gap-2">
        <button
          onClick={() => vote("oui")}
          disabled={pending || !isMember}
          className={`flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
            myVote === "oui"
              ? "border-verifie bg-verifie text-white"
              : "border-verifie/40 text-verifie hover:bg-verifie/10 disabled:opacity-50"
          }`}
        >
          👍 Pour
          {oui > 0 && (
            <span className="ml-1.5 text-xs opacity-80">({oui})</span>
          )}
        </button>
        <button
          onClick={() => vote("non")}
          disabled={pending || !isMember}
          className={`flex-1 rounded-lg border px-4 py-2.5 text-sm font-medium transition-colors ${
            myVote === "non"
              ? "border-conteste bg-conteste text-white"
              : "border-conteste/40 text-conteste hover:bg-conteste/10 disabled:opacity-50"
          }`}
        >
          👎 Contre
          {non > 0 && (
            <span className="ml-1.5 text-xs opacity-80">({non})</span>
          )}
        </button>
      </div>

      {/* Barre de résultat */}
      {total > 0 && (
        <div>
          <div className="mb-1 flex justify-between text-xs text-encre-ghost">
            <span>{oui} pour · {ouiPct}%</span>
            <span>{non} contre · {nonPct}%</span>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-creme-200">
            <div
              className="h-full rounded-full bg-verifie transition-all"
              style={{ width: `${ouiPct}%` }}
            />
          </div>
          <div className="mt-1 text-center text-xs text-encre-ghost">
            {total} vote{total > 1 ? "s" : ""}
          </div>
        </div>
      )}

      {/* Messages */}
      {error && <p className="text-xs text-conteste">{error}</p>}
      {!isMember && (
        <p className="text-xs text-encre-muted">
          Vous devez être membre du programme pour voter.
        </p>
      )}
      {myVote && (
        <p className="text-xs text-encre-ghost">
          Votre vote : <b>{myVote === "oui" ? "Pour" : "Contre"}</b> — vous pouvez changer d&apos;avis.
        </p>
      )}
    </div>
  );
}
