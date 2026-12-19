export const STUDY_BANNERS = [
  {
    id: "canopy",
    name: "Canopy",
    className: "bg-gradient-to-br from-emerald-950 via-emerald-800 to-teal-600",
    svgUrl: "/banners/banner-canopy.svg",
  },
  {
    id: "horizon",
    name: "Horizon",
    className: "bg-gradient-to-br from-rose-950 via-orange-800 to-amber-500",
    svgUrl: "/banners/banner-horizon.svg",
  },
  {
    id: "tidal",
    name: "Tidal",
    className: "bg-gradient-to-br from-sky-950 via-blue-800 to-cyan-500",
    svgUrl: "/banners/banner-tidal.svg",
  },
  {
    id: "bloom",
    name: "Bloom",
    className: "bg-gradient-to-br from-fuchsia-950 via-purple-800 to-pink-500",
    svgUrl: "/banners/banner-bloom.svg",
  },
  {
    id: "mineral",
    name: "Mineral",
    className: "bg-gradient-to-br from-slate-950 via-slate-700 to-stone-500",
    svgUrl: "/banners/banner-mineral.svg",
  },
  {
    id: "meadow",
    name: "Meadow",
    className: "bg-gradient-to-br from-lime-950 via-green-800 to-emerald-500",
    svgUrl: "/banners/banner-meadow.svg",
  },
  {
    id: "aurora",
    name: "Aurora",
    className: "bg-gradient-to-br from-indigo-950 via-purple-900 to-cyan-500",
    svgUrl: "/banners/banner-aurora.svg",
  },
  {
    id: "solar",
    name: "Solar",
    className: "bg-gradient-to-br from-red-950 via-orange-800 to-yellow-500",
    svgUrl: "/banners/banner-solar.svg",
  },
  {
    id: "cosmic",
    name: "Cosmic",
    className: "bg-gradient-to-br from-slate-950 via-indigo-950 to-blue-600",
    svgUrl: "/banners/banner-cosmic.svg",
  },
  {
    id: "oasis",
    name: "Oasis",
    className: "bg-gradient-to-br from-teal-950 via-teal-800 to-emerald-400",
    svgUrl: "/banners/banner-oasis.svg",
  },
] as const;

export type StudyBannerTheme = (typeof STUDY_BANNERS)[number]["id"];

export function isStudyBannerTheme(value: unknown): value is StudyBannerTheme {
  return (
    typeof value === "string" &&
    STUDY_BANNERS.some((banner) => banner.id === value)
  );
}

export function getStudyBanner(theme: string | null | undefined) {
  return STUDY_BANNERS.find((banner) => banner.id === theme) ?? STUDY_BANNERS[0];
}

export const BANNER_ASPECT_RATIOS = ["16:9", "21:9", "3:1", "4:1"] as const;

export type BannerAspectRatio = (typeof BANNER_ASPECT_RATIOS)[number];

export const BANNER_ASPECT_OPTIONS: ReadonlyArray<{
  value: BannerAspectRatio;
  label: string;
}> = [
  { value: "16:9", label: "16:9 Landscape" },
  { value: "21:9", label: "21:9 Wide banner" },
  { value: "3:1", label: "3:1 Flat banner" },
  { value: "4:1", label: "4:1 Slim banner" },
];

export const DEFAULT_BANNER_ASPECT: BannerAspectRatio = "16:9";

export function isBannerAspectRatio(value: unknown): value is BannerAspectRatio {
  return (
    typeof value === "string" &&
    (BANNER_ASPECT_RATIOS as readonly string[]).includes(value)
  );
}

export function normalizeBannerAspect(value: unknown): BannerAspectRatio {
  return isBannerAspectRatio(value) ? value : DEFAULT_BANNER_ASPECT;
}

export function bannerAspectCss(value: unknown): string {
  return normalizeBannerAspect(value).replace(":", " / ");
}

