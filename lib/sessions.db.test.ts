import { randomUUID } from "node:crypto";
import { asc, eq, sql } from "drizzle-orm";
import { afterEach, expect, test, vi } from "vitest";
import { getDb, runTransaction } from "@/lib/db/client";
import { dailyRequests, messages, sessions } from "@/lib/db/schema";
import { createTestVisitor } from "@/lib/db/testing/visitors";
import {
  deleteExpiredRows,
  findSession,
  saveReply,
  saveUserMessage,
  type SavedMessage,
} from "@/lib/sessions";

const question = { id: "js-request-race-1", topic: "javascript" } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

function save(
  visitorId: string,
  sessionId: string,
  id: string,
  text: string,
  isNewSession = false,
) {
  const message = { id, text };
  return saveUserMessage(visitorId, {
    sessionId,
    question,
    message,
    isNewSession,
  });
}

function expectSaved(result: SavedMessage | string): SavedMessage {
  if (typeof result === "string") throw new Error(`Not saved: ${result}`);
  return result;
}

/** A session with the message "u1". */
async function createSession(visitorId: string) {
  const sessionId = randomUUID();
  const first = expectSaved(
    await save(visitorId, sessionId, "u1", "Answer", true),
  );
  return { sessionId, first };
}

async function readTexts(sessionId: string) {
  const rows = await getDb()
    .select({ text: messages.text })
    .from(messages)
    .where(eq(messages.sessionId, sessionId))
    .orderBy(asc(messages.position));
  return rows.map(({ text }) => text);
}

async function readOwner(sessionId: string) {
  const [session] = await getDb()
    .select({ visitorId: sessions.visitorId })
    .from(sessions)
    .where(eq(sessions.id, sessionId));
  return session?.visitorId;
}

async function setAge(sessionId: string, age: string) {
  await getDb()
    .update(sessions)
    .set({ updatedAt: sql`now() - ${age}::interval` })
    .where(eq(sessions.id, sessionId));
}

test("another visitor can't find a session or write to it", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);

  expect(await findSession(visitorId, sessionId)).toEqual({
    status: "found",
    questionId: question.id,
  });
  expect(await findSession(otherVisitorId, sessionId)).toEqual({
    status: "missing",
    isTaken: true,
  });
  expect(await save(otherVisitorId, sessionId, "u1", "Stolen")).toBe("missing");
  expect(await save(otherVisitorId, sessionId, "u2", "Stolen", true)).toBe(
    "missing",
  );
  const reply = { id: "a1", text: "Stolen" };
  expect(await saveReply(otherVisitorId, first, reply)).toBe(false);

  expect(await readTexts(sessionId)).toEqual(["Answer"]);
  expect(await readOwner(sessionId)).toBe(visitorId);
});

test("two visitors can't create the same session at the same time", async () => {
  const visitorIds = [createTestVisitor(), createTestVisitor()];
  const sessionId = randomUUID();
  const results = await Promise.all(
    visitorIds.map((id) => save(id, sessionId, "u1", id, true)),
  );
  const losers = results.filter((result) => result === "missing");
  expect(losers).toHaveLength(1);
  const owner = visitorIds[results.findIndex((r) => r !== "missing")];
  expect(await readOwner(sessionId)).toBe(owner);
  expect(await readTexts(sessionId)).toEqual([owner]);
});

test("a reply that is saved late stays before the next message", async () => {
  const visitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  const second = expectSaved(await save(visitorId, sessionId, "u2", "More"));
  await saveReply(visitorId, second, { id: "a2", text: "Second reply" });
  await saveReply(visitorId, first, { id: "a1", text: "Partial" });
  expect(await readTexts(sessionId)).toEqual([
    "Answer",
    "Partial",
    "More",
    "Second reply",
  ]);
});

test("a resent message replaces its text and the later messages", async () => {
  const visitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  await saveReply(visitorId, first, { id: "a1", text: "Reply" });
  const second = expectSaved(await save(visitorId, sessionId, "u2", "Old"));

  expectSaved(await save(visitorId, sessionId, "u2", "New"));
  expect(await readTexts(sessionId)).toEqual(["Answer", "Reply", "New"]);

  // The reply to the old text ends only now.
  const late = { id: "a2", text: "Late" };
  expect(await saveReply(visitorId, second, late)).toBe(false);
  expect(await readTexts(sessionId)).toEqual(["Answer", "Reply", "New"]);

  expectSaved(await save(visitorId, sessionId, "u1", "Again"));
  expect(await readTexts(sessionId)).toEqual(["Again"]);
});

test("a resent message that can't be saved changes nothing, and logs no text", async () => {
  const visitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  await saveReply(visitorId, first, { id: "a1", text: "Reply" });
  const log = vi.spyOn(console, "error").mockImplementation(() => {});

  // Postgres refuses this character, after the old messages were deleted.
  expect(await save(visitorId, sessionId, "u1", "secret\u0000")).toBe(
    "unavailable",
  );

  expect(await readTexts(sessionId)).toEqual(["Answer", "Reply"]);
  expect(log).toHaveBeenCalledOnce();
  const text = JSON.stringify(log.mock.calls);
  expect(text).toContain("saveUserMessage failed: 22021");
  expect(text).not.toContain("secret");
});

test("a deleted session doesn't come back", async () => {
  const visitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  await getDb().delete(sessions).where(eq(sessions.id, sessionId));

  const reply = { id: "a1", text: "Reply" };
  expect(await saveReply(visitorId, first, reply)).toBe(false);
  expect(await save(visitorId, sessionId, "u2", "More")).toBe("missing");
  expect(await readOwner(sessionId)).toBeUndefined();
});

test("a session expires 90 days after its last message", async () => {
  const visitorId = createTestVisitor();
  const { sessionId } = await createSession(visitorId);

  await setAge(sessionId, "89 days 23 hours");
  expect(await findSession(visitorId, sessionId)).toMatchObject({
    status: "found",
  });
  // A new message starts the 90 days again.
  expectSaved(await save(visitorId, sessionId, "u2", "More"));
  const [session] = await getDb()
    .select({ isNew: sql<boolean>`updated_at > now() - interval '1 minute'` })
    .from(sessions)
    .where(eq(sessions.id, sessionId));
  expect(session?.isNew).toBe(true);

  await setAge(sessionId, "90 days 1 hour");
  expect(await findSession(visitorId, sessionId)).toEqual({
    status: "missing",
    isTaken: false,
  });
  expect(await save(visitorId, sessionId, "u3", "Late")).toBe("missing");
  // A new session can have its id, without the old messages.
  expectSaved(await save(visitorId, sessionId, "u1", "New", true));
  expect(await readTexts(sessionId)).toEqual(["New"]);
});

test("the cleanup deletes only expired sessions and earlier days", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  const expired = await createSession(visitorId);
  const kept = await createSession(visitorId);
  const otherExpired = await createSession(otherVisitorId);
  const otherKept = await createSession(otherVisitorId);
  await setAge(expired.sessionId, "90 days 1 hour");
  await setAge(otherExpired.sessionId, "90 days 1 hour");
  await setAge(kept.sessionId, "89 days 23 hours");
  const now = Date.now();
  const [yesterday, today] = [now - 86_400_000, now].map((time) =>
    new Date(time).toISOString().slice(0, 10),
  ) as [string, string];
  await getDb()
    .insert(dailyRequests)
    .values([
      { visitorId, day: yesterday, count: 1 },
      { visitorId, day: today, count: 2 },
    ]);

  await deleteExpiredRows();

  expect(await readTexts(expired.sessionId)).toEqual([]);
  expect(await readOwner(expired.sessionId)).toBeUndefined();
  expect(await readOwner(otherExpired.sessionId)).toBeUndefined();
  expect(await readTexts(kept.sessionId)).toEqual(["Answer"]);
  expect(await readTexts(otherKept.sessionId)).toEqual(["Answer"]);
  const days = await getDb()
    .select({ count: dailyRequests.count })
    .from(dailyRequests)
    .where(eq(dailyRequests.visitorId, visitorId));
  expect(days).toEqual([{ count: 2 }]);
});

test("a failed cleanup doesn't stop a new session", async () => {
  const visitorId = createTestVisitor();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(getDb(), "delete").mockImplementationOnce(() => {
    throw new Error("secret");
  });
  const { sessionId } = await createSession(visitorId);
  expect(await readTexts(sessionId)).toEqual(["Answer"]);
  expect(JSON.stringify(log.mock.calls)).toContain("deleteExpiredRows failed");
  expect(JSON.stringify(log.mock.calls)).not.toContain("secret");
});

test("a failed transaction closes its connection, a good one keeps it", async () => {
  const pool = getDb().$client;
  await runTransaction(async (tx) => tx.execute(sql`select 1`));
  const before = pool.totalCount;
  expect(before).toBeGreaterThan(0);
  await expect(
    runTransaction(async () => {
      throw new Error("Query read timeout");
    }),
  ).rejects.toThrow("Query read timeout");
  expect(pool.totalCount).toBe(before - 1);
});
