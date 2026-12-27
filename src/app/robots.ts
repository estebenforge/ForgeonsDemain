import type { MetadataRoute } from "next";

function getSiteUrl(): string {
  const configured = (process.env.APP_URL || process.env.AUTH_URL || "").trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return "https://forgeonsdemain.inter-sign.com";
}

/**
 * En phase bêta fermée (ALLOW_INDEXING !== "true"), on bloque l'indexation
 * moteurs de recherche même après retrait de la Basic Auth.
 * Pour l'ouverture publique, passer ALLOW_INDEXING=true dans l'environnement.
 */
export default function robots(): MetadataRoute.Robots {
  if (process.env.ALLOW_INDEXING !== "true") {
    return {
      rules: {
        userAgent: "*",
        disallow: "/",
      },
    };
  }

  const baseUrl = getSiteUrl();
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      disallow: [
        "/api/",
        "/editeur/",
        "/notifications",
        "/rejoindre/",
        "/connexion/verifier",
      ],
    },
    sitemap: `${baseUrl}/sitemap.xml`,
  };
}
