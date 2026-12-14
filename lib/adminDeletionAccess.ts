export const ADMIN_DATA_DELETION_EMAIL = "iammintesnot@gmail.com";

export function canDeletePlatformData(user: { email: string; role: string }): boolean {
  return (
    user.role === "ADMIN" &&
    user.email.trim().toLowerCase() === ADMIN_DATA_DELETION_EMAIL
  );
}
