import { randomUUID } from "node:crypto";
import { and, asc, eq, sql } from "drizzle-orm";
import { afterEach, expect, test, vi } from "vitest";
import { getDb, runTransaction } from "@/lib/db/client";
import { readProgress } from "@/lib/db/progress";
import { dailyRequests, messages, sessions } from "@/lib/db/schema";
import type { Guide } from "@/lib/schemas/guide";
import { createTestVisitor } from "@/lib/db/testing/visitors";
import {
  deleteExpiredRows,
  deleteSession,
  findSession,
  listSessions,
  readSession,
  saveReply,
  saveScore,
  saveUserMessage,
  saveWithReply,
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
  isFirstAnswer = isNewSession,
) {
  const message = { id, text };
  return saveUserMessage(visitorId, {
    sessionId,
    question,
    message,
    isNewSession,
    isFirstAnswer,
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

const score = { correctness: 4, clarity: 3, fix: "Add an example." };
const otherScore = { correctness: 1, clarity: 1, fix: "Start again." };

async function readScore(visitorId: string, sessionId: string) {
  const session = await findSession(visitorId, sessionId);
  if (session.status !== "found") throw new Error("No session");
  return session.score;
}

async function readFirstRatings(sessionId: string) {
  const [session] = await getDb()
    .select({
      correctness: sessions.firstCorrectness,
      clarity: sessions.firstClarity,
    })
    .from(sessions)
    .where(eq(sessions.id, sessionId));
  return session;
}

const noRatings = { correctness: null, clarity: null };

/** As in a session from before release 6, which has no first ratings. */
async function setOldScore(sessionId: string) {
  await getDb()
    .update(sessions)
    .set({ ...score, firstCorrectness: null, firstClarity: null })
    .where(eq(sessions.id, sessionId));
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
    score: null,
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
  expect(await saveReply(otherVisitorId, first, reply, score)).toBe(false);
  expect(await saveScore(otherVisitorId, sessionId, score)).toBe("missing");
  expect(await readScore(visitorId, sessionId)).toBeNull();

  expect(await readTexts(sessionId)).toEqual(["Answer"]);
  expect(await readOwner(sessionId)).toBe(visitorId);
});

test("a session can be read only by its visitor", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  const second = expectSaved(await save(visitorId, sessionId, "u2", "More"));
  // The first reply is saved last, as after Stop.
  await saveReply(visitorId, second, { id: "a2", text: "Second reply" });
  await saveReply(visitorId, first, { id: "a1", text: "Partial" }, score);

  expect(await readSession(visitorId, sessionId)).toEqual({
    questionId: question.id,
    topic: question.topic,
    score,
    messages: [
      { id: "u1", role: "user", text: "Answer" },
      { id: "a1", role: "assistant", text: "Partial" },
      { id: "u2", role: "user", text: "More" },
      { id: "a2", role: "assistant", text: "Second reply" },
    ],
  });
  expect(await readSession(otherVisitorId, sessionId)).toBe("missing");
  expect(await readSession(visitorId, randomUUID())).toBe("missing");
});

test("the list has only the visitor's own sessions, newest first", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  const older = await createSession(visitorId);
  const newer = await createSession(visitorId);
  const other = await createSession(otherVisitorId);
  await setAge(older.sessionId, "2 days");
  await saveScore(visitorId, older.sessionId, score);

  const item = { questionId: question.id, topic: question.topic };
  const updatedAt = expect.any(Date);
  expect(await listSessions(visitorId)).toEqual([
    { ...item, id: newer.sessionId, updatedAt, score: null },
    { ...item, id: older.sessionId, updatedAt, score },
  ]);
  expect(await listSessions(otherVisitorId)).toEqual([
    { ...item, id: other.sessionId, updatedAt, score: null },
  ]);
  expect(await listSessions(createTestVisitor())).toEqual([]);
});

test("the list leaves out expired sessions and unknown topics", async () => {
  const visitorId = createTestVisitor();
  const kept = await createSession(visitorId);
  const expired = await createSession(visitorId);
  const unknown = await createSession(visitorId);
  await setAge(kept.sessionId, "89 days 23 hours");
  await setAge(expired.sessionId, "90 days 1 hour");
  await getDb()
    .update(sessions)
    .set({ topic: "removed-topic" })
    .where(eq(sessions.id, unknown.sessionId));

  expect(await listSessions(visitorId)).toMatchObject([{ id: kept.sessionId }]);
});

test("the list has the 50 newest sessions", async () => {
  const visitorId = createTestVisitor();
  // The first one is the newest.
  const ids = Array.from({ length: 51 }, () => randomUUID());
  await getDb()
    .insert(sessions)
    .values(
      ids.map((id, index) => ({
        id,
        visitorId,
        questionId: question.id,
        topic: question.topic,
        updatedAt: new Date(Date.now() - index * 60_000),
      })),
    );

  const list = await listSessions(visitorId);
  if (list === "unavailable") throw new Error("No list");
  expect(list.map(({ id }) => id)).toEqual(ids.slice(0, 50));
});

test("a failed read isn't a missing session, and logs no values", async () => {
  const visitorId = createTestVisitor();
  const { sessionId } = await createSession(visitorId);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(getDb().$client, "query").mockImplementation(() =>
    Promise.reject(new Error("The connection is lost")),
  );

  expect(await readSession(visitorId, sessionId)).toBe("unavailable");
  expect(await listSessions(visitorId)).toBe("unavailable");
  expect(log).toHaveBeenCalledTimes(2);
  const text = JSON.stringify(log.mock.calls);
  expect(text).toContain("readSession failed");
  expect(text).toContain("listSessions failed");
  expect(text).not.toContain(sessionId);
  expect(text).not.toContain(visitorId);
  // The end of the test deletes its rows.
  vi.restoreAllMocks();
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

test("a session keeps its first saved score", async () => {
  const visitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  const reply = { id: "a1", text: "Reply" };
  expect(await saveReply(visitorId, first, reply, score)).toBe(true);
  expect(await readScore(visitorId, sessionId)).toEqual(score);

  expect(await saveScore(visitorId, sessionId, otherScore)).toEqual(score);
  const second = expectSaved(await save(visitorId, sessionId, "u2", "More"));
  await saveReply(visitorId, second, { id: "a2", text: "Sure" }, otherScore);
  expect(await readScore(visitorId, sessionId)).toEqual(score);
});

test("the first score is also saved as the first ratings", async () => {
  const visitorId = createTestVisitor();
  const ratings = { correctness: 4, clarity: 3 };
  const withReply = await createSession(visitorId);
  await saveReply(
    visitorId,
    withReply.first,
    { id: "a1", text: "Reply" },
    score,
  );
  expect(await readFirstRatings(withReply.sessionId)).toEqual(ratings);

  const requested = await createSession(visitorId);
  expect(await readFirstRatings(requested.sessionId)).toEqual(noRatings);
  await saveScore(visitorId, requested.sessionId, score);
  await saveScore(visitorId, requested.sessionId, otherScore);
  expect(await readFirstRatings(requested.sessionId)).toEqual(ratings);
});

test("an older session keeps its score", async () => {
  const visitorId = createTestVisitor();
  const { sessionId } = await createSession(visitorId);
  await setOldScore(sessionId);
  const average = [{ topic: "javascript", average: 3.5, scoredSessions: 1 }];
  expect(await readProgress(visitorId)).toEqual(average);
  expect(await listSessions(visitorId)).toMatchObject([{ score }]);

  // Another score for it changes nothing, also not its first ratings.
  expect(await saveScore(visitorId, sessionId, otherScore)).toEqual(score);
  expect(await readFirstRatings(sessionId)).toEqual({
    correctness: 4,
    clarity: 3,
  });
  expect(await readProgress(visitorId)).toEqual(average);
});

test("two scores at the same time give the same result", async () => {
  const visitorId = createTestVisitor();
  const { sessionId } = await createSession(visitorId);
  const [a, b] = await Promise.all(
    [score, otherScore].map((s) => saveScore(visitorId, sessionId, s)),
  );
  expect(a).toEqual(b);
  expect(await readScore(visitorId, sessionId)).toEqual(a);
});

test("a score doesn't change the time of the last message", async () => {
  const visitorId = createTestVisitor();
  const { sessionId } = await createSession(visitorId);
  await setAge(sessionId, "10 days");
  expect(await saveScore(visitorId, sessionId, score)).toEqual(score);
  const [session] = await getDb()
    .select({ isOld: sql<boolean>`updated_at < now() - interval '9 days'` })
    .from(sessions)
    .where(eq(sessions.id, sessionId));
  expect(session?.isOld).toBe(true);

  await setAge(sessionId, "90 days 1 hour");
  expect(await saveScore(visitorId, sessionId, score)).toBe("missing");
});

test("a resent first answer gets a new score, a resent follow-up keeps it", async () => {
  const visitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  await saveReply(visitorId, first, { id: "a1", text: "Reply" }, score);
  await save(visitorId, sessionId, "u2", "More");
  await save(visitorId, sessionId, "u2", "More again");
  expect(await readScore(visitorId, sessionId)).toEqual(score);

  const resent = expectSaved(
    await save(visitorId, sessionId, "u1", "Better", false, true),
  );
  expect(await readScore(visitorId, sessionId)).toBeNull();
  // Also if no new score follows, for example after a failed judgment.
  expect(await readFirstRatings(sessionId)).toEqual(noRatings);
  expect(await readProgress(visitorId)).toEqual([]);
  // The reply to the old answer ends only now, with its score.
  const late = { id: "a1", text: "Late" };
  expect(await saveReply(visitorId, first, late, score)).toBe(false);
  expect(await readScore(visitorId, sessionId)).toBeNull();

  await saveReply(visitorId, resent, { id: "a3", text: "Good" }, otherScore);
  expect(await readScore(visitorId, sessionId)).toEqual(otherScore);
  expect(await readFirstRatings(sessionId)).toEqual({
    correctness: 1,
    clarity: 1,
  });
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
  expect(await deleteSession(visitorId, sessionId)).toBe("deleted");

  const reply = { id: "a1", text: "Reply" };
  expect(await saveReply(visitorId, first, reply)).toBe(false);
  expect(await save(visitorId, sessionId, "u2", "More")).toBe("missing");
  expect(await readOwner(sessionId)).toBeUndefined();
});

test("only its visitor can delete a session, with its messages", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  await saveReply(visitorId, first, { id: "a1", text: "Reply" }, score);
  const kept = await createSession(visitorId);
  const day = new Date().toISOString().slice(0, 10);
  await getDb().insert(dailyRequests).values({ visitorId, day, count: 7 });

  expect(await deleteSession(otherVisitorId, sessionId)).toBe("missing");
  expect(await readTexts(sessionId)).toEqual(["Answer", "Reply"]);

  expect(await deleteSession(visitorId, sessionId)).toBe("deleted");
  expect(await readOwner(sessionId)).toBeUndefined();
  expect(await readTexts(sessionId)).toEqual([]);
  expect(await deleteSession(visitorId, sessionId)).toBe("missing");

  // Nothing else is deleted, and the daily limit doesn't start again.
  expect(await readTexts(kept.sessionId)).toEqual(["Answer"]);
  const days = await getDb()
    .select({ count: dailyRequests.count })
    .from(dailyRequests)
    .where(eq(dailyRequests.visitorId, visitorId));
  expect(days).toEqual([{ count: 7 }]);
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
  expect(await readSession(visitorId, sessionId)).toBe("missing");
  expect(await deleteSession(visitorId, sessionId)).toBe("missing");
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

const createGuide = (correctness: number): Guide => ({
  covered: [1],
  explained: [],
  mistakes: [],
  step: 1,
  correctness,
  clarity: 3,
  isFinished: false,
  isAnswerShown: false,
});

test("a reply that is saved late doesn't change the ratings, but the first ones", async () => {
  const visitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  const second = expectSaved(await save(visitorId, sessionId, "u2", "More"));

  const late = { id: "a1", text: "Reply 1", guide: createGuide(2) };
  const newer = { id: "a2", text: "Reply 2", guide: createGuide(4) };
  expect(await saveReply(visitorId, second, newer)).toBe(true);
  expect(await readFirstRatings(sessionId)).toEqual({
    correctness: null,
    clarity: null,
  });
  expect(await saveReply(visitorId, first, late)).toBe(true);

  expect(await readTexts(sessionId)).toEqual([
    "Answer",
    "Reply 1",
    "More",
    "Reply 2",
  ]);
  expect((await readScore(visitorId, sessionId))?.correctness).toBe(4);
  expect(await readFirstRatings(sessionId)).toEqual({
    correctness: 2,
    clarity: 3,
  });
});

test("a saved guide with another shape counts as no guide", async () => {
  const visitorId = createTestVisitor();
  const { sessionId, first } = await createSession(visitorId);
  const guide = createGuide(2);
  await saveReply(visitorId, first, { id: "a1", text: "Reply 1", guide });
  const second = expectSaved(await save(visitorId, sessionId, "u2", "More"));
  await saveReply(visitorId, second, {
    id: "a2",
    text: "Reply 2",
    question: "And then?",
    guide: createGuide(4),
  });
  await getDb()
    .update(messages)
    .set({ guide: { covered: "all", correctness: 1, clarity: 1 } })
    .where(and(eq(messages.sessionId, sessionId), eq(messages.id, "a1")));

  const session = await readSession(visitorId, sessionId);
  if (typeof session === "string") throw new Error(session);
  expect(session.messages.map((message) => message.guide)).toEqual([
    undefined,
    undefined,
    undefined,
    createGuide(4),
  ]);
  expect(session.messages.map((message) => message.question)).toEqual([
    undefined,
    undefined,
    undefined,
    "And then?",
  ]);
  // Without a good guide, the ratings stay, and the message is still saved.
  expectSaved(await save(visitorId, sessionId, "u2", "Again"));
  expect((await readScore(visitorId, sessionId))?.correctness).toBe(4);
});

test("a message is saved with its reply or not at all, and only in an own session", async () => {
  const [visitorId, otherId] = [createTestVisitor(), createTestVisitor()];
  const { sessionId, first } = await createSession(visitorId);
  const guide = createGuide(2);
  await saveReply(visitorId, first, { id: "a1", text: "Reply", guide });
  const newMessage = {
    sessionId,
    question,
    message: { id: "u2", text: "Show me the answer." },
  };
  const reply = { id: "a2", text: "Full answer", guide };

  expect(await saveWithReply(otherId, newMessage, reply)).toBe(false);
  vi.spyOn(console, "error").mockImplementation(() => {});
  // The id of the reply is taken, so the second insert fails.
  expect(
    await saveWithReply(visitorId, newMessage, { ...reply, id: "a1" }),
  ).toBe(false);
  expect(await readTexts(sessionId)).toEqual(["Answer", "Reply"]);

  expect(await saveWithReply(visitorId, newMessage, reply)).toBe(true);
  expect(await readTexts(sessionId)).toEqual([
    "Answer",
    "Reply",
    "Show me the answer.",
    "Full answer",
  ]);
  await deleteSession(visitorId, sessionId);
  expect(await saveWithReply(visitorId, newMessage, reply)).toBe(false);
});

test("a visitor's reply can't change the ratings of another visitor", async () => {
  const [visitorId, otherId] = [createTestVisitor(), createTestVisitor()];
  const { sessionId, first } = await createSession(visitorId);
  const reply = { id: "a1", text: "Reply", guide: createGuide(5) };
  expect(await saveReply(otherId, first, reply)).toBe(false);
  expect(await readScore(visitorId, sessionId)).toBeNull();
  expect(await readTexts(sessionId)).toEqual(["Answer"]);
});
