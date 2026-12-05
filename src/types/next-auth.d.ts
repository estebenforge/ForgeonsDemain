import type { DefaultSession } from "next-auth";
import type { Badge } from "@/types";

// Augmente les types Auth.js pour porter notre id de domaine et le badge.
declare module "next-auth" {
  interface Session {
    user: {
      id: string;
      badge: Badge;
    } & DefaultSession["user"];
  }
  interface User {
    badge?: Badge;
  }
}

declare module "next-auth/jwt" {
  interface JWT {
    uid?: string;
    badge?: Badge;
  }
}
