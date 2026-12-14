import type { Prisma } from "@/generated/prisma/client";

/**
 * Prisma filter that excludes standalone Tinat Forms stored in the Study table
 * from research study listings, public discovery, and landing-page showcases.
 */
export const NON_FORM_STUDY_WHERE: Prisma.StudyWhereInput = {
  NOT: {
    OR: [
      { category: "Tinat Form" },
      { tags: { has: "Tinat Form" } },
    ],
  },
};

/**
 * Prisma filter matching only standalone Tinat Forms.
 */
export const TINAT_FORM_WHERE: Prisma.StudyWhereInput = {
  OR: [
    { category: "Tinat Form" },
    { tags: { has: "Tinat Form" } },
  ],
};

/**
 * Runtime predicate distinguishing a standalone Tinat Form from a research study.
 */
export function isTinatFormRecord(
  record: { category?: string | null; tags?: unknown } | null | undefined
): boolean {
  if (!record) return false;
  return (
    record.category === "Tinat Form" ||
    (Array.isArray(record.tags) && record.tags.includes("Tinat Form"))
  );
}
