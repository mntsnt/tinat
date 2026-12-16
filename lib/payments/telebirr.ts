export type TelebirrRecipient = {
  name: string;
  phone: string;
};

export function normalizeTelebirrPhone(value: unknown): string | null {
  if (typeof value !== "string") return null;
  const digits = value.replace(/[\s\-().+]/g, "");
  if (/^0[79]\d{8}$/.test(digits)) return digits;
  if (/^251[79]\d{8}$/.test(digits)) return `0${digits.slice(3)}`;
  return null;
}

export function getTelebirrRecipient(
  env: Record<string, string | undefined> = process.env
): TelebirrRecipient | null {
  const name = env.TELEBIRR_RECIPIENT_NAME?.trim();
  const phoneValue = env.TELEBIRR_RECIPIENT_NUMBER?.trim();
  if (!name || name.length > 120 || !phoneValue) return null;

  const phone = normalizeTelebirrPhone(phoneValue);
  return phone ? { name, phone } : null;
}

export function isTelebirrPaymentMethod(value: unknown): value is "telebirr" {
  return typeof value === "string" && value.trim().toLowerCase() === "telebirr";
}
