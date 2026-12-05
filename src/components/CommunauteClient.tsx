"use client";

import { useState, useTransition } from "react";
import type { Role, User } from "@/types";
import { assignableRoles, canAssignRole, canRemoveMember, ROLE_LABELS } from "@/lib/permissions";
import {
  inviteMemberAction,
  removeMemberAction,
  setMemberRoleAction,
} from "@/app/(app)/editeur/[programId]/communaute/actions";

export interface MemberRow {
  userId: string;
  role: Role;
  user: User | null;
}

const ROLE_DESCRIPTIONS: Record<Role, string> = {
  proprietaire: "Gère tous les rôles, peut supprimer/archiver le programme",
  collaborateur: "Édite le programme, accepte/refuse/met au vote les propositions, nomme collabs et modérateurs",
  moderateur: "Ajoute et exclut des contributeurs",
  contributeur: "Propose des modifications, vote sur les propositions mises au vote",
  auditeur: "Atteste ou conteste les chiffrages",
};

const ROLE_COLORS: Record<Role, string> = {
  proprietaire: "bg-encre text-creme-50 border-encre",
  collaborateur: "bg-verifie/10 text-verifie border-verifie/40",
  moderateur: "bg-or/10 text-or border-or/40",
  contributeur: "bg-capital-biodiv/10 text-capital-biodiv border-capital-biodiv/40",
  auditeur: "bg-creme-200 text-encre-muted border-trait",
};

export function CommunauteClient({
  programId,
  slug,
  myRole,
  myUserId,
  initialMembers,
}: {
  programId: string;
  slug: string;
  myRole: Role;
  myUserId: string;
  initialMembers: MemberRow[];
}) {
  const [members, setMembers] = useState<MemberRow[]>(initialMembers);
  const [inviteEmail, setInviteEmail] = useState("");
  const [inviteRole, setInviteRole] = useState<Role>("contributeur");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");
  const [pending, startTransition] = useTransition();

  const canAssign = assignableRoles(myRole);

  function flash(msg: string, isError = false) {
    if (isError) { setError(msg); setSuccess(""); }
    else { setSuccess(msg); setError(""); }
    setTimeout(() => { setError(""); setSuccess(""); }, 3500);
  }

  function handleSetRole(targetUserId: string, newRole: Role) {
    startTransition(async () => {
      const res = await setMemberRoleAction({ programId, slug, targetUserId, newRole });
      if ("error" in res) { flash(res.error, true); return; }
      setMembers((prev) =>
        prev.map((m) => m.userId === targetUserId ? { ...m, role: newRole } : m),
      );
      flash(`Rôle mis à jour : ${ROLE_LABELS[newRole]}`);
    });
  }

  function handleRemove(targetUserId: string) {
    startTransition(async () => {
      const res = await removeMemberAction({ programId, slug, targetUserId });
      if ("error" in res) { flash(res.error, true); return; }
      setMembers((prev) => prev.filter((m) => m.userId !== targetUserId));
      flash("Membre retiré.");
    });
  }

  function handleInvite() {
    if (!inviteEmail.trim()) return;
    startTransition(async () => {
      const res = await inviteMemberAction({ programId, slug, email: inviteEmail.trim(), role: inviteRole });
      if ("error" in res) { flash(res.error, true); return; }
      setInviteEmail("");
      flash("Invitation envoyée.");
      // Rechargement des membres depuis le serveur n'est pas possible ici sans
      // router.refresh() — le revalidatePath côté serveur suffira au prochain rendu.
    });
  }

  return (
    <div className="space-y-6">
      {/* Messages de retour */}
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

      {/* Tableau des membres */}
      <div className="card overflow-hidden">
        <div className="border-b border-trait px-5 py-3">
          <span className="label">Membres ({members.length})</span>
        </div>
        <div className="divide-y divide-trait">
          {members.map((m) => {
            const isMe = m.userId === myUserId;
            const targetRole = m.role;
            const canChangeRole = !isMe && canAssignRole(myRole, targetRole, targetRole);
            const canRemove = !isMe && canRemoveMember(myRole, targetRole);

            return (
              <div key={m.userId} className="flex flex-wrap items-center gap-3 px-5 py-4">
                {/* Avatar */}
                <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-creme-200 text-sm font-semibold text-encre-muted">
                  {(m.user?.name ?? m.userId).charAt(0).toUpperCase()}
                </div>

                {/* Identité */}
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="font-medium truncate">
                      {m.user?.name ?? m.userId}
                    </span>
                    {isMe && (
                      <span className="text-[10px] text-encre-ghost">(vous)</span>
                    )}
                  </div>
                  {m.user?.email && (
                    <div className="text-xs text-encre-ghost truncate">{m.user.email}</div>
                  )}
                </div>

                {/* Badge rôle actuel */}
                <span className={`rounded-full border px-2.5 py-0.5 text-xs ${ROLE_COLORS[targetRole]}`}>
                  {ROLE_LABELS[targetRole]}
                </span>

                {/* Sélecteur de rôle */}
                {canChangeRole && canAssign.length > 0 && (
                  <select
                    value={targetRole}
                    disabled={pending}
                    onChange={(e) => handleSetRole(m.userId, e.target.value as Role)}
                    className="field py-1 text-xs w-36"
                  >
                    {canAssign.map((r) => (
                      <option key={r} value={r} disabled={!canAssignRole(myRole, targetRole, r)}>
                        {ROLE_LABELS[r]}
                      </option>
                    ))}
                  </select>
                )}

                {/* Bouton retirer */}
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

      {/* Formulaire d'invitation */}
      {canAssign.length > 0 && (
        <div className="card p-5">
          <div className="label mb-3">Ajouter un membre</div>
          <div className="flex flex-wrap gap-2 items-end">
            <div className="flex-1 min-w-48">
              <label className="label text-[10px] mb-1">Adresse e-mail</label>
              <input
                type="email"
                className="field text-sm"
                placeholder="prenom@exemple.fr"
                value={inviteEmail}
                onChange={(e) => setInviteEmail(e.target.value)}
                onKeyDown={(e) => e.key === "Enter" && handleInvite()}
              />
            </div>
            <div className="w-40">
              <label className="label text-[10px] mb-1">Rôle</label>
              <select
                className="field text-sm"
                value={inviteRole}
                onChange={(e) => setInviteRole(e.target.value as Role)}
              >
                {canAssign.map((r) => (
                  <option key={r} value={r}>{ROLE_LABELS[r]}</option>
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
          {inviteRole && (
            <p className="mt-2 text-xs text-encre-ghost">{ROLE_DESCRIPTIONS[inviteRole]}</p>
          )}
        </div>
      )}

      {/* Légende des rôles */}
      <details className="card overflow-hidden">
        <summary className="cursor-pointer px-5 py-3 text-sm font-medium select-none">
          Légende des rôles
        </summary>
        <div className="divide-y divide-trait border-t border-trait">
          {(["proprietaire", "collaborateur", "moderateur", "contributeur"] as Role[]).map((r) => (
            <div key={r} className="flex items-start gap-3 px-5 py-3">
              <span className={`mt-0.5 shrink-0 rounded-full border px-2 py-0.5 text-[10px] ${ROLE_COLORS[r]}`}>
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
