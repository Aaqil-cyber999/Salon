type PostgresLikeError = {
  code?: unknown;
  constraint_name?: unknown;
  constraint?: unknown;
  message?: unknown;
};

function asError(error: unknown): PostgresLikeError | null {
  return typeof error === "object" && error !== null
    ? (error as PostgresLikeError)
    : null;
}

export function pgErrorCode(error: unknown): string | null {
  const code = asError(error)?.code;
  return typeof code === "string" ? code : null;
}

export function pgConstraintName(error: unknown): string | null {
  const value = asError(error)?.constraint_name ?? asError(error)?.constraint;
  return typeof value === "string" ? value : null;
}

/** 23P01 — exclusion constraint violation (overlapping active bookings). */
export function isExclusionViolation(error: unknown): boolean {
  return pgErrorCode(error) === "23P01";
}

/** 23505 — unique violation. */
export function isUniqueViolation(error: unknown): boolean {
  return pgErrorCode(error) === "23505";
}

export function isOverlapViolation(error: unknown): boolean {
  return (
    isExclusionViolation(error) &&
    (pgConstraintName(error) === "bookings_no_overlap" ||
      pgConstraintName(error) === null)
  );
}
