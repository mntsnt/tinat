/**
 * Parses a human-friendly 1-based row range expression such as "1-10, 15, 20-25"
 * into sorted unique 0-based row indices within [0, maxRows).
 */
export function parseRowRangeIndices(expression: string, maxRows: number): number[] {
  if (!expression.trim() || maxRows <= 0) return [];
  const selected = new Set<number>();

  for (const rawToken of expression.split(",")) {
    const token = rawToken.trim();
    if (!token) continue;

    const rangeMatch = token.match(/^(\d+)\s*-\s*(\d+)$/);
    if (rangeMatch) {
      const start = Math.max(1, Number(rangeMatch[1]));
      const end = Math.min(maxRows, Number(rangeMatch[2]));
      const low = Math.min(start, end);
      const high = Math.max(start, end);
      for (let rowNum = low; rowNum <= high; rowNum += 1) {
        selected.add(rowNum - 1);
      }
      continue;
    }

    if (/^\d+$/.test(token)) {
      const rowNum = Number(token);
      if (rowNum >= 1 && rowNum <= maxRows) {
        selected.add(rowNum - 1);
      }
    }
  }

  return Array.from(selected).sort((a, b) => a - b);
}
