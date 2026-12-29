import type { Prisma } from "@/generated/prisma/client";

export const PLACEHOLDER_PASSWORD_HASHES = [
  "GUEST_USER_NO_LOGIN",
  "NONE",
] as const;

export const REGISTERED_USER_WHERE: Prisma.UserWhereInput = {
  passwordHash: {
    notIn: [...PLACEHOLDER_PASSWORD_HASHES],
  },
  NOT: [
    {
      email: {
        endsWith: "@guest.tinat.app",
      },
    },
    {
      AND: [
        {
          email: {
            startsWith: "anon-",
          },
        },
        {
          email: {
            endsWith: "@tinat.app",
          },
        },
      ],
    },
  ],
};

/**
 * Pure TypeScript predicate matching REGISTERED_USER_WHERE so analytics,
 * exports, and tests consistently exclude non-signup placeholder records.
 */
export function isPlaceholderUser(user: {
  email?: string | null;
  passwordHash?: string | null;
}): boolean {
  const email = (user.email ?? "").trim().toLowerCase();
  const passwordHash = user.passwordHash ?? "";

  if (
    passwordHash === "GUEST_USER_NO_LOGIN" ||
    passwordHash === "NONE"
  ) {
    return true;
  }

  if (email.endsWith("@guest.tinat.app")) {
    return true;
  }

  if (email.startsWith("anon-") && email.endsWith("@tinat.app")) {
    return true;
  }

  return false;
}
