import type { MetadataRoute } from "next";
import { SITE_URL } from "@/lib/siteUrl";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin/",
          "/researcher/",
          "/participant/",
          "/collector/",
          "/projects/",
          "/forms/",
          "/dashboard/",
          "/profile/",
          "/api/",
          "/ai/",
        ],
      },
    ],
    sitemap: `${SITE_URL}/sitemap.xml`,
  };
}
