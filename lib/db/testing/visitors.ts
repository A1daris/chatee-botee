import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { onTestFinished } from "vitest";
import { getDb } from "@/lib/db/client";
import { dailyRequests, sessions } from "@/lib/db/schema";

/** A new visitor id for one test. The test's end deletes the visitor's rows. */
export function createTestVisitor(): string {
  const visitorId = randomUUID();
  onTestFinished(() => deleteTestVisitor(visitorId));
  return visitorId;
}

/** Deletes the rows of one visitor only, never a whole table. */
export async function deleteTestVisitor(visitorId: string) {
  const db = getDb();
  // The messages go with their session.
  await db.delete(sessions).where(eq(sessions.visitorId, visitorId));
  await db.delete(dailyRequests).where(eq(dailyRequests.visitorId, visitorId));
}
