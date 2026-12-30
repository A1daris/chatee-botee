import { test as base, type BrowserContext, type Page } from "@playwright/test";
import { inArray } from "drizzle-orm";
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import { dailyRequests, sessions } from "@/lib/db/schema";
import { readTestDatabaseUrl } from "@/lib/db/testing/database";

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

/** Deletes the rows of these visitors only, never a whole table. */
async function deleteVisitors(ids: string[]) {
  if (ids.length === 0) return;
  // Not getDb() from the app, because "server-only" works only in Next.js.
  const pool = new Pool({ connectionString: readTestDatabaseUrl() });
  try {
    const db = drizzle({ client: pool });
    // The messages go with their session.
    await db.delete(sessions).where(inArray(sessions.visitorId, ids));
    await db.delete(dailyRequests).where(inArray(dailyRequests.visitorId, ids));
  } finally {
    await pool.end();
  }
}
