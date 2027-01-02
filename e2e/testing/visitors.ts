import { randomUUID } from "node:crypto";
import { test as base, type BrowserContext, type Page } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { dailyRequests, messages, sessions } from "@/lib/db/schema";
import { readTestDatabaseUrl } from "@/lib/db/testing/database";
import type { Topic } from "@/lib/schemas/question";

/**
 * `openBrowser()` gives a page in a new browser, so with another visitor. The
 * end of the test closes it and deletes the rows of its visitor.
 */
export const test = base.extend<{ openBrowser: () => Promise<Page> }>({
  openBrowser: async ({ browser }, provide) => {
    const contexts: BrowserContext[] = [];
    await provide(async () => {
      const context = await browser.newContext();
      contexts.push(context);
      return context.newPage();
    });

    const visitorIds: string[] = [];
    for (const context of contexts) {
      const cookies = await context.cookies();
      const cookie = cookies.find(({ name }) => name === "visitor-id");
      if (cookie) visitorIds.push(cookie.value);
      await context.close();
    }
    await deleteVisitors(visitorIds);
  },
});

interface SavedScore {
  topic: Topic;
  correctness: number;
  clarity: number;
}

/**
 * Makes the page's browser a new visitor with one session for each score. The
 * fake model gives fixed scores, so a test can't choose which topic is weak.
 */
export async function saveScores(page: Page, scores: SavedScore[]) {
  const visitorId = await becomeVisitor(page);
  await withTestDatabase((db) =>
    db.insert(sessions).values(
      scores.map((score) => ({
        ...score,
        id: randomUUID(),
        visitorId,
        questionId: "test-question",
        fix: "Add an example.",
      })),
    ),
  );
}

/** A chat from before release 6: a score with `fix`, and a reply without a guide. */
export async function saveOldChat(page: Page) {
  const visitorId = await becomeVisitor(page);
  const sessionId = randomUUID();
  await withTestDatabase(async (db) => {
    await db.insert(sessions).values({
      id: sessionId,
      visitorId,
      questionId: "js-long-task-1",
      topic: "javascript",
      correctness: 5,
      clarity: 4,
      fix: "Add an example.",
    });
    await db.insert(messages).values([
      { sessionId, id: "u1", role: "user", text: "My old answer" },
      { sessionId, id: "a1", role: "assistant", text: "The old feedback" },
    ]);
  });
  return sessionId;
}

/** Makes the page's browser a new visitor. */
async function becomeVisitor(page: Page) {
  const visitorId = randomUUID();
  // First the cookie, because openBrowser() uses it to delete the rows.
  await page
    .context()
    .addCookies([
      { name: "visitor-id", value: visitorId, url: "http://localhost:3000" },
    ]);
  return visitorId;
}

/** Deletes the rows of these visitors only, never a whole table. */
async function deleteVisitors(ids: string[]) {
  if (ids.length === 0) return;
  await withTestDatabase(async (db) => {
    // The messages go with their session.
    await db.delete(sessions).where(inArray(sessions.visitorId, ids));
    await db.delete(dailyRequests).where(inArray(dailyRequests.visitorId, ids));
  });
}

async function withTestDatabase(run: (db: NodePgDatabase) => Promise<unknown>) {
  // Not getDb() from the app, because "server-only" works only in Next.js.
  const pool = new Pool({ connectionString: readTestDatabaseUrl() });
  try {
    await run(drizzle({ client: pool }));
  } finally {
    await pool.end();
  }
}
