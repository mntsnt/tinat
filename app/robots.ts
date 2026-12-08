import type { MetadataRoute } from "next";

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
    sitemap: "https://tinat.app.aletcloud.com/sitemap.xml",
  };
}
