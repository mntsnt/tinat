export interface PlatformGuideAttachedContext {
  id: string;
  title: string;
  isForm: boolean;
}

const PLATFORM_GUIDE_PATTERN =
  /\b(how\s+(?:do|can|to)|where\s+(?:is|are|can|do)|settings?|telegram|bot|google\s*drive|orcid|zotero|apps?\s+section|integrations?|connect|link\s+(?:my|account)|disconnect|unlink|password|security|notification|appearance|theme|dark\s*mode|light\s*mode|verify|verification|fayda|profile|create\s+(?:a\s+)?(?:study|form|project)|skip\s*logic|conditional|export|spss|stata|csv|excel|xlsx|qr\s*code|ask\s*deck|tinat\s*ask|tinat\s*form|tinat\s*academy|academy|collector|enumerator|invite|collaborat|graph\s*builder|sample\s*size|statistical\s*calculator|calculator|analysis\s*studio|literature\s*review|bookmark|save\s+stud)\b/i;

export function shouldIncludePlatformGuide(content: string): boolean {
  return PLATFORM_GUIDE_PATTERN.test(content);
}

/**
 * Provides strictly verified internal routes and step-by-step instructions
 * for the Tinat Researcher platform so Tinat AI never invents broken links.
 */
export function buildPlatformGuideContext(
  attached?: PlatformGuideAttachedContext | null
): string {
  const attachedLines = attached
    ? attached.isForm
      ? [
          `- Attached Form "${attached.title}": [Open Form Responses](/forms/${attached.id}/responses) | [Edit Form](/forms/${attached.id}/edit) | [Public Fill Link](/f/${attached.id})`,
        ]
      : [
          `- Attached Study "${attached.title}": [Open Study](/researcher/studies/${attached.id}) | [Analysis Studio](/researcher/studies/${attached.id}?view=visualizations) | [Collectors](/researcher/studies/${attached.id}?view=collectors) | [Discussion & Comments](/researcher/studies/${attached.id}?view=discussion)`,
        ]
    : [];

  return [
    "VERIFIED TINAT PLATFORM GUIDE & NAVIGATION LINKS:",
    "When the user asks how to use Tinat, configure settings, connect apps, or find a feature, answer clearly in concise steps and link directly using ONLY the verified Markdown links below. Do NOT invent any URLs or paths not listed here.",
    "",
    "### Settings & Connected Apps",
    "- **Telegram Bot Connection**: Open [Settings → Apps](/researcher/settings#integrations), click **Connect Telegram**, then press **Start** in the Telegram chat (link expires in 10 minutes). Once linked, use `/menu` in Telegram for studies, forms, CSV/Excel/SPSS/R/Stata exports, QR codes (PNG + SVG), Tinat Ask decks, collector apps, comments, and live literature search. You can disconnect anytime in [Settings → Apps](/researcher/settings#integrations) or with `/unlink` inside Telegram.",
    "- **Other Connected Apps (Google Drive, ORCID, Zotero)**: Manage all external app integrations under [Settings → Apps](/researcher/settings#integrations).",
    "- **Account overview**: [Settings → Account overview](/researcher/settings#account)",
    "- **Profile information (name, bio, photo, institution)**: [Settings → Profile information](/researcher/settings#profile)",
    "- **Password & Security**: [Settings → Security](/researcher/settings#security)",
    "- **Notifications preferences**: [Settings → Notifications](/researcher/settings#notifications) and inbox at [Notifications](/researcher/notifications)",
    "- **Appearance / Dark & Light theme**: [Settings → Appearance](/researcher/settings#appearance)",
    "- **Fayda / Researcher Verification**: [Settings → Verification](/researcher/settings#verification)",
    "",
    "### Core Researcher Pages & Tools",
    "- **Dashboard** (study pace, unanswered comments, pending collector apps, daily study): [Researcher Dashboard](/researcher)",
    "- **My Studies**: [My Studies](/researcher/studies) | **Create a Study**: [Create Study](/researcher/studies/new)",
    "- **Tinat Forms** (standalone link-only forms with prompt-only AI & skip logic): [Tinat Forms](/forms) | [Create Form](/forms/new)",
    "- **Research Projects** (collaborative team workspaces): [Research Projects](/projects) | [Create Project](/projects/new)",
    "- **Literature Review** (PubMed, ScholarXiv, ClinicalTrials.gov): [Literature](/researcher/literature)",
    "- **Tinat Ask** (public Q&A profile, QR codes, shareable answer decks): [Tinat Ask](/ask)",
    "- **Tinat Academy** (research curriculum & Analysis Academy): [Tinat Academy](/academy)",
    "- **Graph Builder**: [Graph Builder](/research-tools/graph-builder)",
    "- **Sample Size Calculator** (direct tool link, hidden from sidebar): [Sample Size Calculator](/research-tools/sample-size-calculator)",
    "- **Statistical Calculator** (direct tool link, hidden from sidebar): [Statistical Calculator](/research-tools/statistical-calculator)",
    "",
    "### Common Workflows",
    "- **Add skip logic to a Tinat Form**: Open [Create Form](/forms/new) (or edit a form with 0 responses), click **Add skip logic** on Question 2 or later, then pick an earlier question, operator, and trigger value. Prompt-only **Generate with AI** can also draft skip-logic rules automatically.",
    "- **Export Form responses (CSV / Excel)**: Open the form's **Responses** tab (or from Telegram: **My Forms** → select form → **Export CSV / Excel**). Supports custom row/column filters on the web.",
    "- **Export Study datasets (CSV, Excel + Codebook, SPSS .sav, R .zip, Stata .zip)**: Open the study's Analysis Studio (or from Telegram: **My Studies** → select study → **Export Responses**).",
    "- **Download QR codes (PNG + SVG)**: Available inside each study/form/Ask page, or in Telegram via `/qr`.",
    ...(attachedLines.length > 0 ? ["", "### Currently Attached Resource", ...attachedLines] : []),
  ].join("\n");
}
