export const LOCKED_CATEGORY_SLUGS = {
  FIRST_YEAR: "first-year-student",
  SECOND_THIRD_YEAR: "second-third-year-student",
  GUEST_STAFF: "guest-staff",
} as const;

const LOCKED_SLUGS_SET = new Set<string>(Object.values(LOCKED_CATEGORY_SLUGS));

const LOCK_LABELS: Record<string, string> = {
  [LOCKED_CATEGORY_SLUGS.FIRST_YEAR]: "Locked exclusively for 1st Year students (₹99).",
  [LOCKED_CATEGORY_SLUGS.SECOND_THIRD_YEAR]: "Locked exclusively for 2nd & 3rd Year students (₹149).",
  [LOCKED_CATEGORY_SLUGS.GUEST_STAFF]: "Locked exclusively for Guest / Staff (₹249).",
};

/**
 * Maps an Academic Year / Role selection to its mandatory locked category slug.
 * Returns null for unrecognized free-text values.
 */
export function getLockedCategorySlugForYear(academicYear: string): string | null {
  const normalized = academicYear.trim().toLowerCase();
  if (!normalized) return null;

  if (
    normalized === "first year" ||
    normalized === "1st year" ||
    normalized === "1st" ||
    normalized === "fy" ||
    normalized.includes("1st year")
  ) {
    return LOCKED_CATEGORY_SLUGS.FIRST_YEAR;
  }

  if (
    normalized === "second year" ||
    normalized === "2nd year" ||
    normalized === "sy" ||
    normalized === "third year" ||
    normalized === "3rd year" ||
    normalized === "ty" ||
    normalized.includes("2nd year") ||
    normalized.includes("3rd year")
  ) {
    return LOCKED_CATEGORY_SLUGS.SECOND_THIRD_YEAR;
  }

  if (
    normalized === "guest / staff" ||
    normalized === "guest/staff" ||
    normalized === "guest" ||
    normalized === "staff" ||
    normalized === "faculty" ||
    normalized === "final year" ||
    normalized === "4th year" ||
    normalized === "postgraduate"
  ) {
    return LOCKED_CATEGORY_SLUGS.GUEST_STAFF;
  }

  return null;
}

/**
 * Returns null when the category is permitted for the given Academic Year / Role,
 * or a clear user-facing lock reason when blocked.
 */
export function getCategoryLockReason(categorySlug: string, academicYear: string): string | null {
  if (!LOCKED_SLUGS_SET.has(categorySlug)) {
    return null;
  }
  const requiredSlug = getLockedCategorySlugForYear(academicYear);
  if (requiredSlug === categorySlug) {
    return null;
  }
  return LOCK_LABELS[categorySlug] ?? "This category is locked for another year or role.";
}

export function isCategoryAllowedForAcademicYear(categorySlug: string, academicYear: string): boolean {
  return getCategoryLockReason(categorySlug, academicYear) === null;
}
