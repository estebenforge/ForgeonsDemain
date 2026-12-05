import { handlers } from "@/lib/auth";

// Handler NextAuth (Auth.js v5). Expose /api/auth/* (session, signin, signout,
// callbacks). Route standard Next.js — aucun binding spécifique à un hébergeur.
export const { GET, POST } = handlers;
