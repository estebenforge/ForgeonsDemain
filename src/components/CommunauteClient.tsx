"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import type { InvitationLink, ProgramGovernance, Role, User } from "@/types";
import {
  assignableRoles,
  canAssignRole,
  canRemoveMember,
  ROLE_LABELS,
} from "@/lib/permissions";
import {
  createInvitationLinkAction,
  inviteMemberAction,
  removeMemberAction,
  revokeInvitationLinkAction,
  saveGovernanceAction,
  setBlocReferentsAction,
  setMemberRoleAction,
} from "@/app/(app)/editeur/[programId]/communaute/actions";

export interface MemberRow {
  userId: string;
  role: Role;
  user: Omit<User, "email"> | null;
}

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  proprietaire: "Contrôle total : rôles, visibilité, règles de vote, suppression",
  collaborateur: "Édite tout le programme, gère les commissions et valide les propositions",
  gestionnaire_budget:
    "Pilote le chiffrage budgétaire officiel, les scénarios macroéconomiques et les liens de financement, sans modifier le texte politique",
  referent: "Pilote une ou plusieurs commissions : édite uniquement ses Blocs assignés",
  moderateur: "Modère les débats, met les propositions au vote et invite des contributeurs",
  contributeur: "Participe aux débats internes, propose et vote sur les propositions",
  auditeur: "Atteste ou conteste les chiffrages avec sources",
};

const ROLE_COLORS: Record<Role, string> = {
  proprietaire: "bg-encre text-creme-50 border-encre",
  collaborateur: "bg-verifie/10 text-verifie border-verifie/40",
  gestionnaire_budget: "bg-or-bg text-or border-or-border",
  referent: "bg-capital-eau/10 text-capital-eau border-capital-eau/40",
  moderateur: "bg-creme-200 text-encre-soft border-trait",
  contributeur: "bg-capital-biodiv/10 text-capital-biodiv border-capital-biodiv/40",
  auditeur: "bg-creme-100 text-encre-muted border-trait",
};

export function CommunauteClient({
  programId,
  slug,
  myRole,
  myUserId,
  initialMembers,
  blocs,
  initialBlocReferents,
  initialLinks,
  initialGovernance,
}: {
  programId: string;
  slug: string;
  myRole: Role;
  myUserId: string;
  initialMembers: MemberRow[];
  blocs: { id: string; title: string }[];
  initialBlocReferents: Record<string, string[]>;
  initialLinks: InvitationLink[];
  initialGovernance: ProgramGovernance;
}) {
  const router = useRouter();
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [blocReferents, setBlocReferents] =
    useState<Record<string, string[]>>(initialBlocReferents);
  const [links, setLinks] = useState<InvitationLink[]>(initialLinks);
  const [gov, setGov] = useState<ProgramGovernance>(initialGovernance);

  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("contributeur");

  const [linkRole, setLinkRole] = useState<
    "collaborateur" | "gestionnaire_budget" | "referent" | "moderateur" | "contributeur"
  >("contributeur");
  const [linkBlocIds, setLinkBlocIds] = useState<string[]>([]);
  const [linkDays, setLinkDays] = useState(7);
  const [linkMaxUses, setLinkMaxUses] = useState("");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [nowMs] = useState(() => Date.now());
  const [pending, startTransition] = useTransition();

  const canAssign = assignableRoles(myRole);
  const canEditCommissions = myRole === "proprietaire" || myRole === "collaborateur";
  const isOwner = myRole === "proprietaire";
  const referentCandidates = members.filter((m) => m.role === "referent");

  function flash(msg: string, isError = false) {
    if (isError) {
      setError(msg);
      setSuccess("");
    } else {
      setSuccess(msg);
      setError("");
    }
    setTimeout(() => {
      setError("");
      setSuccess("");
    }, 4000);
  }

  function handleSetRole(targetUserId: string, newRole: Role) {
    startTransition(async () => {
      const res = await setMemberRoleAction({ programId, slug, targetUserId, newRole });
      if ("error" in res) {
        flash(res.error, true);
        return;
      }
      setMembers((prev) =>
        prev.map((m) => (m.userId === targetUserId ? { ...m, role: newRole } : m)),
      );
      flash(`Rôle mis à jour : ${ROLE_LABELS[newRole]}`);
    });
  }

  function handleRemove(targetUserId: string) {
    startTransition(async () => {
      const res = await removeMemberAction({ programId, slug, targetUserId });
      if ("error" in res) {
        flash(res.error, true);
        return;
      }
      setMembers((prev) => prev.filter((m) => m.userId !== targetUserId));
      flash("Membre retiré.");
    });
  }

  function handleInvite() {
    if (!inviteEmail.trim()) return;
    startTransition(async () => {
      const res = await inviteMemberAction({
        programId,
        slug,
        email: inviteEmail.trim(),
        role: inviteRole,
      });
      if ("error" in res) {
        flash(res.error, true);
        return;
      }
      setMembers((prev) =>
        prev.some((m) => m.userId === res.member.userId)
          ? prev.map((m) => (m.userId === res.member.userId ? res.member : m))
          : [...prev, res.member],
      );
      setInviteEmail("");
      flash("Membre ajouté au programme.");
      router.refresh();
    });
  }

  function toggleBlocReferent(blocId: string, userId: string) {
    const current = blocReferents[blocId] ?? [];
    const next = current.includes(userId)
      ? current.filter((id) => id !== userId)
      : [...current, userId];
    setBlocReferents((prev) => ({ ...prev, [blocId]: next }));
    startTransition(async () => {
      const res = await setBlocReferentsAction({ programId, blocId, userIds: next });
      if ("error" in res) {
        flash(res.error, true);
        return;
      }
      flash("Référents du bloc enregistrés.");
    });
  }

  function handleCreateLink() {
    startTransition(async () => {
      const parsedMax = linkMaxUses.trim() ? Number(linkMaxUses) : null;
      const res = await createInvitationLinkAction({
        programId,
        role: linkRole,
        scopedBlocIds: linkRole === "referent" ? linkBlocIds : [],
        expiresInDays: linkDays,
        maxUses: parsedMax && Number.isFinite(parsedMax) ? parsedMax : null,
      });
      if ("error" in res) {
        flash(res.error, true);
        return;
      }
      setLinks((prev) => [res.link, ...prev]);
      flash("Lien d'invitation créé.");
    });
  }

  function handleRevokeLink(linkId: string) {
    startTransition(async () => {
      const res = await revokeInvitationLinkAction({ programId, linkId });
      if ("error" in res) {
        flash(res.error, true);
        return;
      }
      setLinks((prev) =>
        prev.map((l) =>
          l.id === linkId ? { ...l, revokedAt: new Date().toISOString() } : l,
        ),
      );
      flash("Lien révoqué.");
    });
  }

  function handleSaveGovernance() {
    startTransition(async () => {
      const res = await saveGovernanceAction({ programId, governance: gov });
      if ("error" in res) {
        flash(res.error, true);
        return;
      }
      flash("Règles de vote et d'adoption enregistrées.");
    });
  }

  function copyLink(code: string) {
    const url = `${window.location.origin}/rejoindre/${code}`;
    navigator.clipboard?.writeText(url);
    flash("Lien copié dans le presse-papiers.");
  }

  return (
    <div className="space-y-6">
      {error && (
        <div className="rounded-lg border border-conteste/30 bg-conteste/5 px-4 py-2 text-sm text-conteste">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-verifie/30 bg-verifie/5 px-4 py-2 text-sm text-verifie">
          ✓ {success}
        </div>
      )}

      {/* 1. Tableau des membres */}
      <div className="card overflow-hidden">
        <div className="border-b border-trait px-5 py-3">
          <span className="label">Membres ({members.length})</span>
        </div>
        <div className="divide-y divide-trait">
          {members.map((m) => {
            const isMe = m.userId === myUserId;
            const targetRole = m.role;
            const canChangeRole =
              !isMe &&
              canAssign.some((r) => canAssignRole(myRole, targetRole, r));
            const canRemove = !isMe && canRemoveMember(myRole, targetRole);

            return (
              <div
                key={m.userId}
                className="flex flex-wrap items-center gap-3 px-5 py-4"
              >
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-creme-200 text-sm font-semibold text-encre-muted">
                  {(m.user?.name ?? m.userId).charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="truncate font-medium">
                      {m.user?.name ?? m.userId}
                    </span>
                    {isMe && (
                      <span className="text-[10px] text-encre-ghost">(vous)</span>
                    )}
                  </div>
                </div>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs ${ROLE_COLORS[targetRole]}`}
                >
                  {ROLE_LABELS[targetRole]}
                </span>
                {canChangeRole && canAssign.length > 0 && (
                  <select
                    value={targetRole}
                    disabled={pending}
                    onChange={(e) => handleSetRole(m.userId, e.target.value as Role)}
                    className="field w-40 py-1 text-xs"
                  >
                    {canAssign.map((r) => (
                      <option
                        key={r}
                        value={r}
                        disabled={!canAssignRole(myRole, targetRole, r)}
                      >
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                )}
                {canRemove && (
                  <button
                    onClick={() => {
                      if (confirm(`Retirer ${m.user?.name ?? m.userId} du programme ?`)) {
                        handleRemove(m.userId);
                      }
                    }}
                    disabled={pending}
                    className="btn px-2.5 py-1 text-xs text-conteste hover:border-conteste/40 hover:bg-conteste/5"
                  >
                    Retirer
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* 2. Commissions — Référents par Bloc */}
      {canEditCommissions && blocs.length > 0 && (
        <div className="card p-5">
          <div className="label">Commissions thématiques — Référents par Bloc</div>
          <p className="mt-1 text-xs text-encre-muted">
            Un membre au rôle <b>Référent de bloc</b> ne peut modifier que les Blocs cochés ci-dessous.
            <span className="ml-2 font-mono text-encre">
              ({blocs.filter((b) => (blocReferents[b.id]?.length ?? 0) > 0).length}/{blocs.length}{" "}
              blocs couverts)
            </span>
          </p>
          <div className="mt-4 overflow-x-auto rounded-lg border border-trait">
            <table className="w-full text-left text-xs">
              <thead>
                <tr className="border-b border-trait bg-creme-100/70 text-[11px] text-encre-muted">
                  <th className="px-4 py-2">Bloc thématique</th>
                  <th className="px-4 py-2">Référent(s) assigné(s)</th>
                  <th className="px-4 py-2 text-right">Invitation ciblée</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-trait">
                {blocs.map((b) => {
                  const assigned = blocReferents[b.id] ?? [];
                  return (
                    <tr key={b.id}>
                      <td className="px-4 py-2.5 font-medium text-encre">{b.title}</td>
                      <td className="px-4 py-2.5">
                        {referentCandidates.length === 0 ? (
                          <span className="text-[11px] text-encre-muted">
                            Aucun référent (attribuez le rôle « Référent » ou invitez →)
                          </span>
                        ) : (
                          <div className="flex flex-wrap gap-1.5">
                            {referentCandidates.map((ref) => {
                              const checked = assigned.includes(ref.userId);
                              return (
                                <label
                                  key={ref.userId}
                                  className={`cursor-pointer rounded-full border px-2.5 py-0.5 text-[11px] ${
                                    checked
                                      ? "border-verifie bg-verifie/10 text-verifie"
                                      : "border-trait bg-creme-100 text-encre-muted"
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    className="mr-1.5"
                                    checked={checked}
                                    disabled={pending}
                                    onChange={() => toggleBlocReferent(b.id, ref.userId)}
                                  />
                                  {ref.user?.name ?? ref.userId}
                                </label>
                              );
                            })}
                          </div>
                        )}
                      </td>
                      <td className="px-4 py-2.5 text-right">
                        <button
                          type="button"
                          onClick={() => {
                            setLinkRole("referent");
                            setLinkBlocIds([b.id]);
                            document
                              .getElementById("invite-links-section")
                              ?.scrollIntoView({ behavior: "smooth" });
                          }}
                          className="btn px-2.5 py-1 text-[11px]"
                        >
                          + Inviter un référent
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* 3. Liens d'invitation partageables */}
      {canAssign.length > 0 && (
        <div id="invite-links-section" className="card p-5 space-y-4">
          <div>
            <div className="label">Liens d&apos;invitation partageables</div>
            <p className="mt-1 text-xs text-encre-muted">
              Idéal pour embarquer une commission (Signal, WhatsApp, email) même si les personnes n&apos;ont pas encore de compte.
            </p>
          </div>

          <div className="grid gap-3 sm:grid-cols-4 items-end">
            <div>
              <label className="label mb-1 block text-[10px]">Rôle attribué</label>
              <select
                className="field text-xs"
                value={linkRole}
                onChange={(e) =>
                  setLinkRole(
                    e.target.value as
                      | "collaborateur"
                      | "gestionnaire_budget"
                      | "referent"
                      | "moderateur"
                      | "contributeur",
                  )
                }
              >
                {canAssign
                  .filter((r) => r !== "proprietaire")
                  .map((r) => (
                    <option key={r} value={r}>
                      {ROLE_LABELS[r]}
                    </option>
                  ))}
              </select>
            </div>
            <div>
              <label className="label mb-1 block text-[10px]">Expire dans (jours)</label>
              <input
                type="number"
                min={1}
                max={90}
                className="field text-xs"
                value={linkDays}
                onChange={(e) => setLinkDays(Number(e.target.value) || 7)}
              />
            </div>
            <div>
              <label className="label mb-1 block text-[10px]">Max usages (opt.)</label>
              <input
                type="number"
                min={1}
                max={500}
                className="field text-xs"
                placeholder="Illimité"
                value={linkMaxUses}
                onChange={(e) => setLinkMaxUses(e.target.value)}
              />
            </div>
            <button
              onClick={handleCreateLink}
              disabled={pending}
              className="btn btn-primary text-xs py-2"
            >
              + Générer un lien
            </button>
          </div>

          {linkRole === "referent" && blocs.length > 0 && (
            <div className="rounded-lg border border-trait bg-creme-100 p-3">
              <div className="label mb-2 text-[10px]">Blocs assignés à ce lien référent</div>
              <div className="flex flex-wrap gap-2">
                {blocs.map((b) => {
                  const active = linkBlocIds.includes(b.id);
                  return (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() =>
                        setLinkBlocIds((prev) =>
                          active ? prev.filter((id) => id !== b.id) : [...prev, b.id],
                        )
                      }
                      className={`rounded-full border px-2.5 py-1 text-xs ${
                        active
                          ? "border-encre bg-encre text-creme-50"
                          : "border-trait bg-surface text-encre-soft"
                      }`}
                    >
                      {b.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {links.length > 0 && (
            <div className="divide-y divide-trait rounded-lg border border-trait">
              {links.map((l) => {
                const revoked = Boolean(l.revokedAt);
                const expired = new Date(l.expiresAt).getTime() < nowMs;
                return (
                  <div
                    key={l.id}
                    className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-encre">/rejoindre/{l.code.slice(0, 10)}…</span>
                        <span className="rounded-full border border-trait bg-creme-100 px-2 py-0.5">
                          {ROLE_LABELS[l.programRole ?? "contributeur"]}
                        </span>
                        {(revoked || expired) && (
                          <span className="text-conteste">
                            {revoked ? "Révoqué" : "Expiré"}
                          </span>
                        )}
                      </div>
                      <div className="text-encre-muted">
                        Utilisé {l.useCount}×{l.maxUses ? ` / ${l.maxUses}` : ""} · expire le{" "}
                        {new Date(l.expiresAt).toLocaleDateString("fr-FR")}
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      {!revoked && !expired && (
                        <>
                          <button
                            onClick={() => copyLink(l.code)}
                            className="btn px-2.5 py-1 text-xs"
                          >
                            Copier le lien
                          </button>
                          <button
                            onClick={() => handleRevokeLink(l.id)}
                            disabled={pending}
                            className="btn px-2.5 py-1 text-xs text-conteste"
                          >
                            Révoquer
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* 4. Règles de vote & propositions (Propriétaire) */}
      <div className="card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <div>
            <div className="label">Règles de vote & propositions</div>
            <p className="mt-1 text-xs text-encre-muted">
              Fixez un seuil simple (nombre de « Pour » ou pourcentage). Aucune fusion automatique : quand le seuil est atteint, un humain adopte explicitement.
            </p>
          </div>
          {!isOwner && (
            <span className="text-xs text-encre-muted">Lecture seule (propriétaire)</span>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="label mb-1 block text-[10px]">Mode de seuil</label>
            <select
              className="field text-sm"
              disabled={!isOwner || pending}
              value={gov.voteMode}
              onChange={(e) =>
                setGov((g) => ({ ...g, voteMode: e.target.value as "COUNT" | "PERCENT" }))
              }
            >
              <option value="COUNT">Nombre fixe de votes « Pour »</option>
              <option value="PERCENT">Pourcentage de « Pour » (%)</option>
            </select>
          </div>

          {gov.voteMode === "COUNT" ? (
            <div>
              <label className="label mb-1 block text-[10px]">
                Nombre de « Pour » requis
              </label>
              <input
                type="number"
                min={1}
                max={10000}
                disabled={!isOwner || pending}
                className="field text-sm"
                value={gov.voteThresholdCount}
                onChange={(e) =>
                  setGov((g) => ({
                    ...g,
                    voteThresholdCount: Math.max(1, Number(e.target.value) || 1),
                  }))
                }
              />
            </div>
          ) : (
            <div>
              <label className="label mb-1 block text-[10px]">
                Pourcentage de « Pour » requis (%)
              </label>
              <input
                type="number"
                min={1}
                max={100}
                disabled={!isOwner || pending}
                className="field text-sm"
                value={gov.voteThresholdPercent}
                onChange={(e) =>
                  setGov((g) => ({
                    ...g,
                    voteThresholdPercent: Math.max(
                      1,
                      Math.min(100, Number(e.target.value) || 60),
                    ),
                  }))
                }
              />
            </div>
          )}

          <div>
            <label className="label mb-1 block text-[10px]">
              Minimum de votants / quorum (optionnel)
            </label>
            <input
              type="number"
              min={1}
              disabled={!isOwner || pending}
              className="field text-sm"
              placeholder="Aucun"
              value={gov.voteMinVoters ?? ""}
              onChange={(e) =>
                setGov((g) => ({
                  ...g,
                  voteMinVoters: e.target.value ? Number(e.target.value) : null,
                }))
              }
            />
          </div>

          <div>
            <label className="label mb-1 block text-[10px]">
              Durée d&apos;un vote en jours (optionnel)
            </label>
            <input
              type="number"
              min={1}
              max={365}
              disabled={!isOwner || pending}
              className="field text-sm"
              placeholder="Sans limite"
              value={gov.voteDurationDays ?? ""}
              onChange={(e) =>
                setGov((g) => ({
                  ...g,
                  voteDurationDays: e.target.value ? Number(e.target.value) : null,
                }))
              }
            />
          </div>

          <div className="sm:col-span-2">
            <label className="label mb-1 block text-[10px]">
              Qui peut soumettre des propositions ?
            </label>
            <select
              className="field text-sm"
              disabled={!isOwner || pending}
              value={gov.propositionsPolicy}
              onChange={(e) =>
                setGov((g) => ({
                  ...g,
                  propositionsPolicy: e.target.value as
                    | "membres_uniquement"
                    | "ouvert_a_tous",
                }))
              }
            >
              <option value="membres_uniquement">Membres du programme uniquement (anti-raid)</option>
              <option value="ouvert_a_tous">Ouvert à tout utilisateur connecté</option>
            </select>
          </div>
        </div>

        {isOwner && (
          <button
            onClick={handleSaveGovernance}
            disabled={pending}
            className="btn btn-primary text-sm"
          >
            Enregistrer les règles de vote
          </button>
        )}
      </div>

      {/* 5. Ajout direct par email (comptes existants) */}
      {canAssign.length > 0 && (
        <div className="card p-5">
          <div className="label mb-3">Ajouter directement un compte existant</div>
          <div className="flex flex-wrap items-end gap-2">
            <div className="min-w-48 flex-1">
              <label className="label mb-1 text-[10px]">Adresse e-mail</label>
              <input
                type="email"
                className="field text-sm"
                placeholder="prenom@exemple.fr"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleInvite()}
              />
            </div>
            <div className="w-44">
              <label className="label mb-1 text-[10px]">Rôle</label>
              <select
                className="field text-sm"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Role)}
              >
                {canAssign.map((r) => (
                  <option key={r} value={r}>
                    {ROLE_LABELS[r]}
                  </option>
                ))}
              </select>
            </div>
            <button
              onClick={handleInvite}
              disabled={pending || !inviteEmail.trim()}
              className="btn btn-primary px-4 py-2 text-sm"
            >
              Ajouter
            </button>
          </div>
          <p className="mt-2 text-xs text-encre-ghost">{ROLE_DESCRIPTIONS[inviteRole]}</p>
        </div>
      )}

      {/* Légende */}
      <details className="card overflow-hidden">
        <summary className="cursor-pointer select-none px-5 py-3 text-sm font-medium">
          Légende des rôles
        </summary>
        <div className="divide-y divide-trait border-t border-trait">
          {(
            [
              "proprietaire",
              "collaborateur",
              "gestionnaire_budget",
              "referent",
              "moderateur",
              "contributeur",
              "auditeur",
            ] as Role[]
          ).map((r) => (
            <div key={r} className="flex items-start gap-3 px-5 py-3">
              <span
                className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${ROLE_COLORS[r]}`}
              >
                {ROLE_LABELS[r]}
              </span>
              <span className="text-xs text-encre-soft">{ROLE_DESCRIPTIONS[r]}</span>
            </div>
          ))}
        </div>
      </details>
    </div>
  );
}
