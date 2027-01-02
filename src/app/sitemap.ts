import type { MetadataRoute } from "next";
import { getStore } from "@/lib/db";

export const dynamic = "force-dynamic";

function getSiteUrl(): string {
  const configured = (process.env.APP_URL || process.env.AUTH_URL || "").trim();
  if (configured && /^https?:\/\//i.test(configured)) {
    return configured.replace(/\/+$/, "");
  }
  return "https://forgeonsdemain.inter-sign.com";
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const baseUrl = getSiteUrl();
  const now = new Date();

  const staticRoutes: MetadataRoute.Sitemap = [
    { url: `${baseUrl}/`, lastModified: now, changeFrequency: "weekly", priority: 1 },
    {
      url: `${baseUrl}/decouvrir`,
      lastModified: now,
      changeFrequency: "daily",
      priority: 0.9,
    },
    {
      url: `${baseUrl}/mentions-legales`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${baseUrl}/confidentialite`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.2,
    },
    {
      url: `${baseUrl}/cgu`,
      lastModified: now,
      changeFrequency: "yearly",
      priority: 0.2,
    },
  ];

  try {
    const programs = await getStore().listPublicProgramSlugs();
    const programRoutes: MetadataRoute.Sitemap = programs.map((p) => ({
      url: `${baseUrl}/programme/${p.slug}`,
      lastModified: p.updatedAt ? new Date(p.updatedAt) : now,
      changeFrequency: "daily",
      priority: 0.8,
    }));
    return [...staticRoutes, ...programRoutes];
  } catch {
    return staticRoutes;
  }
}
