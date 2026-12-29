import { prisma } from "@/lib/prisma";

export type ActivityPoint = {
  date: string;
  users: number;
  studies: number;
  responses: number;
};

export type PlatformActivityTimeline = {
  daily: ActivityPoint[];
  hourly: ActivityPoint[];
  startDate: string;
  updatedAt: string;
};

function utcDayKey(date: Date): string {
  return date.toISOString().slice(0, 10);
}

function utcHourKey(date: Date): string {
  return `${date.toISOString().slice(0, 13)}:00:00Z`;
}

async function safeRawQuery<T>(promise: Promise<T>, fallback: T): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    console.error("Admin activity query failed (using safe fallback):", error);
    return fallback;
  }
}

/**
 * Fetches continuous platform activity (users, studies, responses) from the earliest
 * recorded timestamp up to the current moment, providing both daily history from
 * inception and live hourly buckets for the last 48 hours.
 */
export async function getPlatformActivityTimeline(): Promise<PlatformActivityTimeline> {
  const now = new Date();
  const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const currentHourUtc = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate(), now.getUTCHours())
  );

  const [bounds] = await safeRawQuery(
    prisma.$queryRaw<Array<{ uMin: Date | null; sMin: Date | null; rMin: Date | null }>>`
      SELECT
        (SELECT MIN("createdAt") FROM "User"
          WHERE "passwordHash" NOT IN ('GUEST_USER_NO_LOGIN', 'NONE')
            AND "email" NOT LIKE '%@guest.tinat.app'
            AND NOT ("email" LIKE 'anon-%' AND "email" LIKE '%@tinat.app')) AS "uMin",
        (SELECT MIN("createdAt") FROM "Study") AS "sMin",
        (SELECT MIN("submittedAt") FROM "Response") AS "rMin"
    `,
    [{ uMin: null, sMin: null, rMin: null }]
  );

  const candidates = [bounds?.uMin, bounds?.sMin, bounds?.rMin]
    .filter((d): d is Date => Boolean(d))
    .map((d) => new Date(d));
  const rawEarliest =
    candidates.length > 0
      ? new Date(Math.min(...candidates.map((d) => d.getTime())))
      : todayUtc;
  const startDayUtc = new Date(
    Date.UTC(rawEarliest.getUTCFullYear(), rawEarliest.getUTCMonth(), rawEarliest.getUTCDate())
  );

  // Guard against corrupted historic timestamps (cap max daily span to 5 years)
  const maxDaysSpan = 365 * 5;
  const totalDays = Math.min(
    maxDaysSpan,
    Math.max(1, Math.floor((todayUtc.getTime() - startDayUtc.getTime()) / 86_400_000) + 1)
  );
  const effectiveStartDayUtc = new Date(todayUtc);
  effectiveStartDayUtc.setUTCDate(effectiveStartDayUtc.getUTCDate() - (totalDays - 1));

  // Hourly live window: 48 hours ending at current UTC hour (expands cleanly as hours pass)
  const hourlyHoursCount = 48;
  const hourlyStartUtc = new Date(currentHourUtc);
  hourlyStartUtc.setUTCHours(hourlyStartUtc.getUTCHours() - (hourlyHoursCount - 1));

  const [
    dailyUsers,
    dailyStudies,
    dailyResponses,
    hourlyUsers,
    hourlyStudies,
    hourlyResponses,
  ] = await Promise.all([
    safeRawQuery(
      prisma.$queryRaw<Array<{ bucket: string; count: number }>>`
        SELECT TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS bucket, COUNT(*)::int AS count
        FROM "User"
        WHERE "createdAt" >= ${effectiveStartDayUtc}
          AND "passwordHash" NOT IN ('GUEST_USER_NO_LOGIN', 'NONE')
          AND "email" NOT LIKE '%@guest.tinat.app'
          AND NOT ("email" LIKE 'anon-%' AND "email" LIKE '%@tinat.app')
        GROUP BY 1
      `,
      []
    ),
    safeRawQuery(
      prisma.$queryRaw<Array<{ bucket: string; count: number }>>`
        SELECT TO_CHAR("createdAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS bucket, COUNT(*)::int AS count
        FROM "Study"
        WHERE "createdAt" >= ${effectiveStartDayUtc}
        GROUP BY 1
      `,
      []
    ),
    safeRawQuery(
      prisma.$queryRaw<Array<{ bucket: string; count: number }>>`
        SELECT TO_CHAR("submittedAt" AT TIME ZONE 'UTC', 'YYYY-MM-DD') AS bucket, COUNT(*)::int AS count
        FROM "Response"
        WHERE "submittedAt" >= ${effectiveStartDayUtc}
        GROUP BY 1
      `,
      []
    ),
    safeRawQuery(
      prisma.$queryRaw<Array<{ bucket: string; count: number }>>`
        SELECT TO_CHAR(DATE_TRUNC('hour', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD"T"HH24:00:00"Z"') AS bucket, COUNT(*)::int AS count
        FROM "User"
        WHERE "createdAt" >= ${hourlyStartUtc}
          AND "passwordHash" NOT IN ('GUEST_USER_NO_LOGIN', 'NONE')
          AND "email" NOT LIKE '%@guest.tinat.app'
          AND NOT ("email" LIKE 'anon-%' AND "email" LIKE '%@tinat.app')
        GROUP BY 1
      `,
      []
    ),
    safeRawQuery(
      prisma.$queryRaw<Array<{ bucket: string; count: number }>>`
        SELECT TO_CHAR(DATE_TRUNC('hour', "createdAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD"T"HH24:00:00"Z"') AS bucket, COUNT(*)::int AS count
        FROM "Study"
        WHERE "createdAt" >= ${hourlyStartUtc}
        GROUP BY 1
      `,
      []
    ),
    safeRawQuery(
      prisma.$queryRaw<Array<{ bucket: string; count: number }>>`
        SELECT TO_CHAR(DATE_TRUNC('hour', "submittedAt" AT TIME ZONE 'UTC'), 'YYYY-MM-DD"T"HH24:00:00"Z"') AS bucket, COUNT(*)::int AS count
        FROM "Response"
        WHERE "submittedAt" >= ${hourlyStartUtc}
        GROUP BY 1
      `,
      []
    ),
  ]);

  const toMap = (rows: Array<{ bucket: string; count: number }>) =>
    new Map(rows.map((item) => [item.bucket, Number(item.count) || 0]));

  const dailyUserMap = toMap(dailyUsers);
  const dailyStudyMap = toMap(dailyStudies);
  const dailyResponseMap = toMap(dailyResponses);

  const daily: ActivityPoint[] = Array.from({ length: totalDays }, (_, index) => {
    const d = new Date(effectiveStartDayUtc);
    d.setUTCDate(d.getUTCDate() + index);
    const key = utcDayKey(d);
    return {
      date: key,
      users: dailyUserMap.get(key) ?? 0,
      studies: dailyStudyMap.get(key) ?? 0,
      responses: dailyResponseMap.get(key) ?? 0,
    };
  });

  const hourlyUserMap = toMap(hourlyUsers);
  const hourlyStudyMap = toMap(hourlyStudies);
  const hourlyResponseMap = toMap(hourlyResponses);

  const hourly: ActivityPoint[] = Array.from({ length: hourlyHoursCount }, (_, index) => {
    const h = new Date(hourlyStartUtc);
    h.setUTCHours(h.getUTCHours() + index);
    const key = utcHourKey(h);
    return {
      date: key,
      users: hourlyUserMap.get(key) ?? 0,
      studies: hourlyStudyMap.get(key) ?? 0,
      responses: hourlyResponseMap.get(key) ?? 0,
    };
  });

  return {
    daily,
    hourly,
    startDate: utcDayKey(effectiveStartDayUtc),
    updatedAt: now.toISOString(),
  };
}
