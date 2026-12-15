import { timingSafeEqual } from "node:crypto";

export type AdminDeletePasswordCheck =
  | "valid"
  | "missing"
  | "invalid"
  | "not_configured";

export function checkAdminDeletePassword(
  candidatePassword: unknown
): AdminDeletePasswordCheck {
  const expectedPassword = process.env.ADMIN_DELETE_PASSWORD;
  if (!expectedPassword || expectedPassword.length < 8) {
    return "not_configured";
  }
  if (typeof candidatePassword !== "string" || !candidatePassword) {
    return "missing";
  }

  const expectedBytes = Buffer.from(expectedPassword, "utf8");
  const candidateBytes = Buffer.from(candidatePassword, "utf8");
  if (expectedBytes.length !== candidateBytes.length) {
    return "invalid";
  }

  return timingSafeEqual(expectedBytes, candidateBytes) ? "valid" : "invalid";
}
