export const CANONICAL_SITE_URL = "https://tinat.et";

export const SITE_URL = (
  process.env.NEXT_PUBLIC_APP_URL || CANONICAL_SITE_URL
).replace(/\/$/, "");
