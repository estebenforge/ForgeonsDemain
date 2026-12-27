"use client";

import { useState, useTransition } from "react";
import type { ApiTokenRecord } from "@/lib/db/types";
import { createApiTokenAction, revokeApiTokenAction } from "@/app/parametres/api/actions";

const EXPIRY_OPTIONS = [
  { label: "90 jours (recommandé)", value: "90" },
  { label: "30 jours", value: "30" },
  { label: "1 an", value: "365" },
  { label: "Sans expiration", value: "" },
];

export function ApiKeysClient({
  initialTokens,
  apiBaseUrl,
  renderedAtIso,
}: {
  initialTokens: ApiTokenRecord[];
  apiBaseUrl: string;
  renderedAtIso: string;
}) {
  const [tokens, setTokens] = useState<ApiTokenRecord[]>(initialTokens);
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("90");
  const [createdSecret, setCreatedSecret] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pending, startTransition] = useTransition();

  function handleCreate(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setCreatedSecret(null);
    setCopied(false);

    startTransition(async () => {
      const res = await createApiTokenAction({
        name,
        expiresInDays: expiry ? Number(expiry) : null,
      });
      if (!res.ok) {
        setError(res.error);
        return;
      }
      setCreatedSecret(res.rawToken);
      setTokens((prev) => [res.record, ...prev]);
      setName("");
    });
  }

  function handleRevoke(tokenId: string) {
    startTransition(async () => {
      await revokeApiTokenAction(tokenId);
      setTokens((prev) =>
        prev.map((t) =>
          t.id === tokenId ? { ...t, revokedAt: new Date().toISOString() } : t,
        ),
      );
    });
  }

  async function copySecret() {
    if (!createdSecret) return;
    await navigator.clipboard.writeText(createdSecret);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  }

  return (
    <div className="space-y-6">
      <form onSubmit={handleCreate} className="card space-y-4 p-5">
        <div>
          <div className="label">Créer une clé API personnelle</div>
          <p className="mt-1 text-xs text-encre-muted">
            La clé hérite exactement de vos droits (propriétaire, collaborateur ou
            référent de bloc). Elle permet à un agent IA ou un script de lire et rédiger
            dans vos brouillons, sans jamais publier automatiquement.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_200px_auto]">
          <div>
            <label htmlFor="api-key-name" className="sr-only">
              Nom de la clé
            </label>
            <input
              id="api-key-name"
              type="text"
              required
              minLength={2}
              maxLength={80}
              placeholder="Ex. Agent rédaction IA, Claude, Script interne…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="field"
            />
          </div>
          <div>
            <label htmlFor="api-key-expiry" className="sr-only">
              Expiration
            </label>
            <select
              id="api-key-expiry"
              value={expiry}
              onChange={(e) => setExpiry(e.target.value)}
              className="field"
            >
              {EXPIRY_OPTIONS.map((o) => (
                <option key={o.label} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={pending || name.trim().length < 2}
            className="btn btn-primary whitespace-nowrap"
          >
            {pending ? "Création…" : "+ Générer une clé"}
          </button>
        </div>

        {error && <p className="text-xs text-conteste">{error}</p>}
      </form>

      {createdSecret && (
        <div className="card space-y-3 border-verifie/60 bg-verifie/5 p-5 text-sm">
          <div className="font-semibold text-verifie">
            ✓ Clé API créée — copiez-la maintenant
          </div>
          <p className="text-xs text-encre-muted">
            Pour votre sécurité, cette clé complète ne sera plus jamais réaffichée.
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <code className="flex-1 overflow-x-auto rounded border border-trait bg-surface px-3 py-2 font-mono text-xs">
              {createdSecret}
            </code>
            <button type="button" onClick={copySecret} className="btn btn-primary text-xs">
              {copied ? "✓ Copié" : "Copier"}
            </button>
          </div>
          <div className="rounded border border-trait bg-surface p-3 font-mono text-xs text-encre-soft">
            curl -H &quot;Authorization: Bearer {createdSecret}&quot; {apiBaseUrl}/api/v1/me
          </div>
        </div>
      )}

      <section className="card overflow-hidden">
        <div className="border-b border-trait px-5 py-3">
          <div className="label">Vos clés API ({tokens.length})</div>
        </div>
        {tokens.length === 0 ? (
          <div className="p-5 text-sm text-encre-muted">
            Aucune clé API créée pour le moment.
          </div>
        ) : (
          <div className="divide-y divide-trait">
            {tokens.map((t) => {
              const isRevoked = Boolean(t.revokedAt);
              const isExpired =
                !isRevoked &&
                t.expiresAt !== null &&
                t.expiresAt !== undefined &&
                t.expiresAt <= renderedAtIso;
              return (
                <div
                  key={t.id}
                  className="flex flex-wrap items-center justify-between gap-3 px-5 py-3.5 text-sm"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-medium">{t.name}</span>
                      <code className="rounded bg-creme-200 px-1.5 py-0.5 font-mono text-xs text-encre-soft">
                        {t.prefix}…
                      </code>
                      {isRevoked && (
                        <span className="rounded-full border border-trait bg-creme-200 px-2 py-0.5 text-[11px] text-encre-muted">
                          Révoquée
                        </span>
                      )}
                      {isExpired && (
                        <span className="rounded-full border border-conteste-border bg-conteste-bg px-2 py-0.5 text-[11px] text-conteste">
                          Expirée
                        </span>
                      )}
                    </div>
                    <div className="mt-1 text-xs text-encre-muted">
                      Créée le {new Date(t.createdAt).toLocaleDateString("fr-FR")}
                      {t.lastUsedAt
                        ? ` · Dernière utilisation : ${new Date(t.lastUsedAt).toLocaleDateString("fr-FR")}`
                        : " · Jamais utilisée"}
                      {t.expiresAt
                        ? ` · Expire le ${new Date(t.expiresAt).toLocaleDateString("fr-FR")}`
                        : " · Sans expiration"}
                    </div>
                  </div>
                  {!isRevoked && (
                    <button
                      type="button"
                      disabled={pending}
                      onClick={() => handleRevoke(t.id)}
                      className="btn border-conteste-border px-3 py-1 text-xs text-conteste"
                    >
                      Révoquer
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
