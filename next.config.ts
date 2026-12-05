import type { NextConfig } from "next";

// Config Next.js standard et portable — aucune primitive spécifique à un hébergeur
// (voir la règle de portabilité dans CLAUDE.md). La cible de production reste à
// décider : on n'ajoute donc ni adaptateur ni binding propriétaire ici.
const nextConfig: NextConfig = {
  reactStrictMode: true,
  typescript: {
    ignoreBuildErrors: false,
  },
  // Le driver SQLite est un module natif : on le laisse hors du bundle serveur
  // (il n'est jamais importé côté client — l'accès données reste serveur).
  serverExternalPackages: ["@libsql/client", "libsql"],
};

export default nextConfig;
