import type { MetadataRoute } from "next";
import { academyModulesData } from "@/lib/academy/content";
import { SITE_URL } from "@/lib/siteUrl";

export default function sitemap(): MetadataRoute.Sitemap {
  const now = new Date();
  const staticEntries: Array<{ path: string; priority: number; changeFrequency: "weekly" | "monthly" }> = [
    { path: "", priority: 1.0, changeFrequency: "weekly" },
    { path: "/academy", priority: 0.9, changeFrequency: "weekly" },
    { path: "/ask", priority: 0.9, changeFrequency: "weekly" },
    { path: "/transparency", priority: 0.8, changeFrequency: "weekly" },
    { path: "/status", priority: 0.6, changeFrequency: "weekly" },
    { path: "/register", priority: 0.8, changeFrequency: "monthly" },
    { path: "/academy/capstone", priority: 0.8, changeFrequency: "monthly" },
    { path: "/login", priority: 0.7, changeFrequency: "monthly" },
    { path: "/privacy", priority: 0.5, changeFrequency: "monthly" },
    { path: "/terms", priority: 0.5, changeFrequency: "monthly" },
    { path: "/charter", priority: 0.4, changeFrequency: "monthly" },
    { path: "/code-of-conduct", priority: 0.4, changeFrequency: "monthly" },
    { path: "/dpa", priority: 0.4, changeFrequency: "monthly" },
    { path: "/agreement", priority: 0.4, changeFrequency: "monthly" },
  ];

  const staticRoutes: MetadataRoute.Sitemap = staticEntries.map((entry) => ({
    url: `${SITE_URL}${entry.path}`,
    lastModified: now,
    changeFrequency: entry.changeFrequency,
    priority: entry.priority,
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
