import { DatabaseConfigError } from "@/lib/db/client";

/** Drizzle's error message has the values of the query, so only the code. */
export function logDatabaseError(operation: string, error: unknown) {
  console.error(`Database: ${operation} failed: ${describe(error)}`);
}

function describe(error: unknown): string {
  if (error instanceof DatabaseConfigError) return error.message;
  // Drizzle puts the original error in `cause`.
  const original = error instanceof Error && error.cause ? error.cause : error;
  return original instanceof Error && "code" in original
    ? String(original.code)
    : "no error code, for example after a timeout";
}
