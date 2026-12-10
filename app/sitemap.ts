import type { MetadataRoute } from "next";
import { academyModulesData } from "@/lib/academy/content";
import { SITE_URL } from "@/lib/siteUrl";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const staticRoutes: MetadataRoute.Sitemap = [
    "",
    "/academy",
    "/academy/capstone",
    "/agreement",
    "/charter",
    "/code-of-conduct",
    "/dpa",
    "/privacy",
    "/terms",
    "/transparency",
  ].map((path) => ({
    url: `${SITE_URL}${path}`,
    lastModified: now,
    changeFrequency: path === "" ? "weekly" : "monthly",
    priority: path === "" ? 1 : 0.7,
  }));

  const academyRoutes: MetadataRoute.Sitemap = academyModulesData.flatMap((module) => [
    {
      url: `${SITE_URL}/academy/${module.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.8,
    },
    ...module.lessons.map((lesson) => ({
      url: `${SITE_URL}/academy/${module.slug}/${lesson.slug}`,
      lastModified: now,
      changeFrequency: "monthly" as const,
      priority: 0.6,
    })),
  ]);

  return [...staticRoutes, ...academyRoutes];
}
