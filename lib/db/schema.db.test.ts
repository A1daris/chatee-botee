import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { expect, test } from "vitest";
import { getDb } from "@/lib/db/client";
import { dailyRequests, messages, sessions } from "@/lib/db/schema";
import { createTestVisitor, deleteTestVisitor } from "./testing/visitors";

async function saveSession(visitorId: string): Promise<string> {
  const id = randomUUID();
  await getDb()
    .insert(sessions)
    .values({ id, visitorId, questionId: "test-question", topic: "react" });
  return id;
}

function readSessions(visitorId: string) {
  return getDb()
    .select()
    .from(sessions)
    .where(eq(sessions.visitorId, visitorId));
}

test("a saved session can be read", async () => {
  const visitorId = createTestVisitor();
  const id = await saveSession(visitorId);
  expect(await readSessions(visitorId)).toEqual([
    {
      id,
      visitorId,
      questionId: "test-question",
      topic: "react",
      correctness: null,
      clarity: null,
      fix: null,
      firstCorrectness: null,
      firstClarity: null,
      createdAt: expect.any(Date),
      updatedAt: expect.any(Date),
    },
  ]);
});

test("deleting a session deletes only its own messages", async () => {
  const visitorId = createTestVisitor();
  const deleted = await saveSession(visitorId);
  const kept = await saveSession(visitorId);
  const db = getDb();
  await db.insert(messages).values([
    { sessionId: deleted, id: "1", role: "user", text: "Deleted" },
    { sessionId: kept, id: "1", role: "user", text: "Kept" },
  ]);
  await db.delete(sessions).where(eq(sessions.id, deleted));

  const readTexts = (sessionId: string) =>
    db
      .select({ text: messages.text })
      .from(messages)
      .where(eq(messages.sessionId, sessionId));
  expect(await readTexts(deleted)).toEqual([]);
  expect(await readTexts(kept)).toEqual([{ text: "Kept" }]);
});

test("a score without all three parts is refused", async () => {
  const visitorId = createTestVisitor();
  const id = await saveSession(visitorId);
  await expect(
    getDb().update(sessions).set({ correctness: 4 }).where(eq(sessions.id, id)),
  ).rejects.toMatchObject({
    cause: { constraint: "sessions_score_all_or_none" },
  });
});

test("the cleanup of one test keeps the rows of another visitor", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  const db = getDb();
  for (const id of [visitorId, otherVisitorId]) {
    await saveSession(id);
    // In the future, so the cleanup in another test file doesn't delete it.
    await db
      .insert(dailyRequests)
      .values({ visitorId: id, day: "2126-01-01", count: 1 });
  }
  await deleteTestVisitor(visitorId);

  const readDays = (id: string) =>
    db.select().from(dailyRequests).where(eq(dailyRequests.visitorId, id));
  expect(await readSessions(visitorId)).toHaveLength(0);
  expect(await readDays(visitorId)).toHaveLength(0);
  expect(await readSessions(otherVisitorId)).toHaveLength(1);
  expect(await readDays(otherVisitorId)).toHaveLength(1);
});
