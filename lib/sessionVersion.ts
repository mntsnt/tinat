export function isSessionVersionCurrent(
  tokenVersion: unknown,
  currentVersion: number,
): boolean {
  if (tokenVersion === undefined) {
    return currentVersion === 0;
  }

  return (
    typeof tokenVersion === "number" &&
    Number.isInteger(tokenVersion) &&
    tokenVersion === currentVersion
  );
}
