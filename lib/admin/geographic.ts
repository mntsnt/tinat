import { prisma } from "@/lib/prisma";
import { REACH_LOCATIONS, type ReachLocation } from "@/app/components/admin/ethiopiaMapData";

export type GeographicHubStat = ReachLocation & {
  researchers: number;
  participants: number;
  collectors: number;
  admins: number;
  activeStudies: number;
  total: number;
  sharePercent: number;
};

export type GeographicSnapshot = {
  hubs: GeographicHubStat[];
  totals: {
    users: number;
    researchers: number;
    participants: number;
    collectors: number;
    admins: number;
    activeStudies: number;
    responses: number;
    mappedUsers: number;
    unassignedUsers: number;
    activeHubs: number;
  };
  updatedAt: string;
};

const HUB_KEYWORDS: Record<string, string[]> = {
  addis: ["addis", "finfinne", "aau", "tikur anbessa", "black lion", "sphmmc", "st. paul", "st paul", "yekatit", "zewditu", "menelik", "alert", "ephi", "ahri"],
  jimma: ["jimma", "jimmah"],
  hawassa: ["hawassa", "awassa", "sidama"],
  gondar: ["gondar", "gonder", "uog"],
  bahirdar: ["bahir dar", "bahirdar", "tibebe ghion", "felege hiwot"],
  mekelle: ["mekelle", "mekele", "ayder", "tigray"],
  arbaminch: ["arba minch", "arbaminch", "gamo"],
  adama: ["adama", "nazret", "nazareth", "astu"],
  harar: ["harar", "haramaya", "dire dawa", "hiwot fana", "alemaya"],
  jijiga: ["jijiga", "jigjiga", "somali", "sheik hassan"],
};

export function matchEthiopianHubId(institution?: string | null): string | null {
  if (!institution) return null;
  const normalized = institution.trim().toLowerCase();
  if (!normalized) return null;

  for (const loc of REACH_LOCATIONS) {
    const keywords = HUB_KEYWORDS[loc.id] ?? [loc.name.toLowerCase()];
    if (keywords.some((kw) => normalized.includes(kw))) {
      return loc.id;
    }
  }
  return null;
}

/**
 * Computes real regional distribution across Ethiopian medical hubs based on
 * registered users' institution profiles and active studies — with zero synthetic baselines.
 */
export async function getGeographicDistribution(): Promise<GeographicSnapshot> {
  const [users, activeStudies, totalResponses] = await Promise.all([
    prisma.user.findMany({
      select: {
        role: true,
        institution: true,
      },
    }),
    prisma.study.findMany({
      where: { status: "ACTIVE" },
      select: {
        researcher: {
          select: { institution: true },
        },
      },
    }),
    prisma.response.count(),
  ]);

  const hubMap = new Map<string, GeographicHubStat>(
    REACH_LOCATIONS.map((loc) => [
      loc.id,
      {
        ...loc,
        researchers: 0,
        participants: 0,
        collectors: 0,
        admins: 0,
        activeStudies: 0,
        total: 0,
        sharePercent: 0,
      },
    ])
  );

  let researchers = 0;
  let participants = 0;
  let collectors = 0;
  let admins = 0;
  let mappedUsers = 0;
  let unassignedUsers = 0;

  for (const user of users) {
    if (user.role === "RESEARCHER") researchers += 1;
    else if (user.role === "PARTICIPANT") participants += 1;
    else if (user.role === "DATA_COLLECTOR") collectors += 1;
    else if (user.role === "ADMIN") admins += 1;

    const hubId = matchEthiopianHubId(user.institution);
    const hub = hubId ? hubMap.get(hubId) : undefined;
    if (hub) {
      mappedUsers += 1;
      hub.total += 1;
      if (user.role === "RESEARCHER") hub.researchers += 1;
      else if (user.role === "PARTICIPANT") hub.participants += 1;
      else if (user.role === "DATA_COLLECTOR") hub.collectors += 1;
      else if (user.role === "ADMIN") hub.admins += 1;
    } else {
      unassignedUsers += 1;
    }
  }

  for (const study of activeStudies) {
    const hubId = matchEthiopianHubId(study.researcher?.institution);
    const hub = hubId ? hubMap.get(hubId) : undefined;
    if (hub) {
      hub.activeStudies += 1;
    }
  }

  const totalUsers = users.length;
  const hubs = Array.from(hubMap.values()).map((hub) => ({
    ...hub,
    sharePercent: totalUsers > 0 ? Math.round((hub.total / totalUsers) * 100) : 0,
  }));

  const activeHubs = hubs.filter((hub) => hub.total > 0 || hub.activeStudies > 0).length;

  return {
    hubs,
    totals: {
      users: totalUsers,
      researchers,
      participants,
      collectors,
      admins,
      activeStudies: activeStudies.length,
      responses: totalResponses,
      mappedUsers,
      unassignedUsers,
      activeHubs,
    },
    updatedAt: new Date().toISOString(),
  };
}
