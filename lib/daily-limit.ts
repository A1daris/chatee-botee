import "server-only";
import { sql } from "drizzle-orm";
import { DatabaseConfigError, getDb } from "@/lib/db/client";
import { dailyRequests } from "@/lib/db/schema";

// Chat and score requests together, from section 6 of docs/spec.md.
const DAILY_LIMIT = 30;

/**
 * Counts a request of this visitor. Returns false when the limit is already
 * used. Without a working database there is no limit, so the app still answers.
 */
export async function countRequest(
  visitorId: string,
  limit = DAILY_LIMIT,
): Promise<boolean> {
  try {
    return (await addRequest(visitorId)) <= limit;
  } catch (error) {
    console.error(`Database: countRequest failed: ${describe(error)}`);
    return true;
  }
}

/** Returns the new count of the day. */
async function addRequest(visitorId: string): Promise<number> {
  const day = new Date().toISOString().slice(0, 10); // UTC
  // One statement, so requests at the same time can't read the same count.
  const [row] = await getDb()
    .insert(dailyRequests)
    .values({ visitorId, day, count: 1 })
    .onConflictDoUpdate({
      target: [dailyRequests.visitorId, dailyRequests.day],
      set: { count: sql`${dailyRequests.count} + 1` },
    })
    .returning({ count: dailyRequests.count });
  if (!row) throw new Error("The query returned no row");
  return row.count;
}

/** Drizzle's error message has the values of the query, so only the code. */
function describe(error: unknown): string {
  if (error instanceof DatabaseConfigError) return error.message;
  // Drizzle puts the original error in `cause`.
  const cause = error instanceof Error ? error.cause : undefined;
  return cause instanceof Error && "code" in cause
    ? String(cause.code)
    : "no error code, for example after a timeout";
}
