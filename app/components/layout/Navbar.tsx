import NavContent, { type NavItem } from "./NavContent";
import { getSession } from "../../../lib/auth";
import { prisma } from "../../../lib/prisma";

export const dynamic = "force-dynamic";

const LANDING_NAV_ITEMS: NavItem[] = [
  { title: "How It Works", href: "/#how-it-works" },
  { title: "Studies", href: "/#pathways" },
  { title: "Academy", href: "/academy" },
  {
    title: "Tools",
    items: [
      {
        title: "Tinat Forms",
        description: "Build standalone surveys & registrations",
        href: "/forms",
      },
      {
        title: "Tinat Ask",
        description: "Public research Q&A and visual question cards",
        href: "/ask",
      },
      {
        title: "Tinat AI",
        description: "Scientific study & literature co-pilot",
        href: "/ai",
      },
      {
        title: "Live Games",
        description: "Host QR research & medical quiz races",
        href: "/researcher/games",
      },
      {
        title: "Research Projects",
        description: "Team workspaces, tasks & references",
        href: "/projects",
      },
    ],
  },
  {
    title: "Contact",
    items: [
      {
        title: "Telegram",
        description: "@tinat_et community & updates",
        href: "https://t.me/tinat_et",
        external: true,
      },
      {
        title: "X (Twitter)",
        description: "@tinat_et announcements",
        href: "https://x.com/tinat_et",
        external: true,
      },
      {
        title: "LinkedIn",
        description: "Tinat on LinkedIn",
        href: "https://www.linkedin.com/company/tinatet",
        external: true,
      },
      {
        title: "Email Support",
        description: "contact.tinatet@gmail.com",
        href: "mailto:contact.tinatet@gmail.com",
        external: true,
      },
      {
        title: "FAQ",
        description: "Common questions answered",
        href: "/#faq",
      },
    ],
  },
];

export async function Navbar() {
  const session = await getSession();
  let user = null;
  if (session?.userId) {
    user = await prisma.user.findUnique({
      where: { id: session.userId },
      select: { name: true, role: true },
    });
  }

  return <NavContent user={user} links={LANDING_NAV_ITEMS} />;
}
