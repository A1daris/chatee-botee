import { randomUUID } from "node:crypto";
import { sql } from "drizzle-orm";
import { afterEach, expect, test, vi } from "vitest";
import { getDb } from "@/lib/db/client";
import { readProgress } from "@/lib/db/progress";
import { sessions } from "@/lib/db/schema";
import { createTestVisitor } from "@/lib/db/testing/visitors";

afterEach(() => {
  vi.restoreAllMocks();
});

type Ratings = [correctness: number, clarity: number];

async function addSession(
  visitorId: string,
  topic: string,
  ratings?: Ratings,
  age = "0 days",
  firstRatings?: [correctness: number, clarity: number | null],
) {
  await getDb()
    .insert(sessions)
    .values({
      id: randomUUID(),
      visitorId,
      questionId: "any-question",
      topic,
      updatedAt: sql`now() - ${age}::interval`,
      ...(ratings && {
        correctness: ratings[0],
        clarity: ratings[1],
        fix: "Add an example.",
      }),
      // Without them, the session is from before release 6.
      ...(firstRatings && {
        firstCorrectness: firstRatings[0],
        firstClarity: firstRatings[1],
      }),
    });
}

/** Sorted, because the query gives no fixed order. */
async function readSorted(visitorId: string) {
  const progress = await readProgress(visitorId);
  if (progress === "unavailable") throw new Error("No progress");
  return progress.sort((a, b) => a.topic.localeCompare(b.topic));
}

test("gives the averages from the example in the spec, for one visitor only", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  await addSession(visitorId, "javascript", [5, 4]);
  await addSession(visitorId, "react", [3, 4]);
  await addSession(visitorId, "browser", [2, 2]);
  await addSession(visitorId, "javascript", [3, 3]);
  await addSession(visitorId, "react", [2, 3]);
  await addSession(otherVisitorId, "react", [5, 5]);
  await addSession(otherVisitorId, "typescript", [1, 1]);

  expect(await readSorted(visitorId)).toEqual([
    { topic: "browser", average: 2, scoredSessions: 1 },
    { topic: "javascript", average: 3.8, scoredSessions: 2 },
    { topic: "react", average: 3, scoredSessions: 2 },
  ]);
  expect(await readSorted(otherVisitorId)).toEqual([
    { topic: "react", average: 5, scoredSessions: 1 },
    { topic: "typescript", average: 1, scoredSessions: 1 },
  ]);
  expect(await readProgress(createTestVisitor())).toEqual([]);
});

test("a better score later in the chat doesn't change the average", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  await addSession(visitorId, "react", [5, 5], "0 days", [2, 3]);
  await addSession(visitorId, "react", [4, 4]);
  await addSession(otherVisitorId, "react", [4, 5], "0 days", [1, 1]);

  // (2 + 3 + 4 + 4) / 4 = 3.25
  expect(await readProgress(visitorId)).toEqual([
    { topic: "react", average: 3.3, scoredSessions: 2 },
  ]);
  expect(await readProgress(otherVisitorId)).toEqual([
    { topic: "react", average: 1, scoredSessions: 1 },
  ]);
});

test("first ratings count only as a pair", async () => {
  const visitorId = createTestVisitor();
  await addSession(visitorId, "react", [4, 4], "0 days", [1, null]);
  expect(await readProgress(visitorId)).toEqual([
    { topic: "react", average: 4, scoredSessions: 1 },
  ]);
});

test("leaves out expired sessions, sessions without a score and unknown topics", async () => {
  const visitorId = createTestVisitor();
  await addSession(visitorId, "react", [4, 4], "89 days 23 hours");
  await addSession(visitorId, "react", [1, 1], "90 days 1 hour");
  await addSession(visitorId, "react");
  await addSession(visitorId, "browser");
  await addSession(visitorId, "removed-topic", [1, 1]);

  expect(await readProgress(visitorId)).toEqual([
    { topic: "react", average: 4, scoredSessions: 1 },
  ]);
});

test("counts more than the 50 sessions in the list, and rounds a half up", async () => {
  const visitorId = createTestVisitor();
  // The mean of 54 x 3.5 and 6 x 3 is exactly 3.45.
  await Promise.all([
    ...Array.from({ length: 54 }, () => addSession(visitorId, "react", [3, 4])),
    ...Array.from({ length: 6 }, () => addSession(visitorId, "react", [3, 3])),
  ]);

  expect(await readProgress(visitorId)).toEqual([
    { topic: "react", average: 3.5, scoredSessions: 60 },
  ]);
});

test("a failed read is unavailable, and logs no values", async () => {
  const visitorId = createTestVisitor();
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(getDb().$client, "query").mockImplementation(() =>
    Promise.reject(new Error("The connection is lost")),
  );

  expect(await readProgress(visitorId)).toBe("unavailable");
  const text = JSON.stringify(log.mock.calls);
  expect(text).toContain("readProgress failed");
  expect(text).not.toContain(visitorId);
  // The end of the test deletes its rows.
  vi.restoreAllMocks();
});
