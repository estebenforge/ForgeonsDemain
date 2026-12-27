"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import type { Badge } from "@/types";
import { signOutAction } from "@/app/connexion/actions";
import { VerifBadge } from "./ui";

// État de connexion résolu CÔTÉ CLIENT, pour que les pages publiques restent en
// génération statique (SSG) : le shell est statique, l'état d'auth s'hydrate
// ensuite via /api/auth/session.
type SessionShape = { user?: { name?: string; badge?: Badge } } | null;

export function AuthStatus() {
  const [session, setSession] = useState<SessionShape>(null);
  const [loaded, setLoaded] = useState(false);

  useEffect(() => {
    fetch("/api/auth/session")
      .then((r) => r.json())
      .then((s) => setSession(s))
      .catch(() => setSession(null))
      .finally(() => setLoaded(true));
  }, []);

  if (!loaded) {
    return <span className="btn pointer-events-none opacity-0">…</span>;
  }
  if (session?.user?.name) {
    return (
      <>
        <Link href="/mes-programmes" className="btn" title="Mes programmes et brouillons privés">
          Mes programmes
        </Link>
        <Link href="/notifications" className="btn" title="Notifications">
          🔔
        </Link>
        <Link href="/parametres/api" className="btn" title="Clés API REST">
          API
        </Link>
        <span className="hidden items-center gap-1.5 sm:flex">
          <span className="text-encre-soft">{session.user.name}</span>
          {session.user.badge && <VerifBadge badge={session.user.badge} verified />}
        </span>
        <form action={signOutAction}>
          <button className="btn" type="submit">
            Se déconnecter
          </button>
        </form>
      </>
    );
  }
  return (
    <Link href="/connexion" className="btn btn-primary">
      Se connecter
    </Link>
  );
}
