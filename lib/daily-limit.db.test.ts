import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { countRequest } from "@/lib/daily-limit";
import { getDb } from "@/lib/db/client";
import { dailyRequests } from "@/lib/db/schema";
import { createTestVisitor } from "@/lib/db/testing/visitors";

beforeEach(() => {
  // Only the date. The database client needs real timers.
  // In the future, because the cleanup in another test file deletes the counts
  // of all earlier days.
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2126-12-26T12:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

function readDays(visitorId: string) {
  return getDb()
    .select({ day: dailyRequests.day, count: dailyRequests.count })
    .from(dailyRequests)
    .where(eq(dailyRequests.visitorId, visitorId))
    .orderBy(dailyRequests.day);
}

test("a visitor has 60 requests per day", async () => {
  const visitorId = createTestVisitor();
  await getDb()
    .insert(dailyRequests)
    .values({ visitorId, day: "2126-12-26", count: 59 });
  expect(await countRequest(visitorId)).toBe(true);
  expect(await countRequest(visitorId)).toBe(false);
});

test("three requests at the same time can't pass a limit of 2", async () => {
  const visitorId = createTestVisitor();
  const results = await Promise.all(
    Array.from({ length: 3 }, () => countRequest(visitorId, 2)),
  );
  expect(results.filter((allowed) => !allowed)).toHaveLength(1);
  expect(await readDays(visitorId)).toEqual([{ day: "2126-12-26", count: 3 }]);
});

test("one visitor's requests don't count for another", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  expect(await countRequest(otherVisitorId, 1)).toBe(true);

  expect(await countRequest(visitorId, 1)).toBe(true);
  expect(await countRequest(visitorId, 1)).toBe(false);

  expect(await readDays(otherVisitorId)).toEqual([
    { day: "2126-12-26", count: 1 },
  ]);
});

test("the day changes at midnight UTC", async () => {
  const visitorId = createTestVisitor();
  expect(await countRequest(visitorId, 1)).toBe(true);
  vi.setSystemTime(new Date("2126-12-26T23:59:59Z"));
  expect(await countRequest(visitorId, 1)).toBe(false);
  vi.setSystemTime(new Date("2126-12-27T00:00:00Z"));
  expect(await countRequest(visitorId, 1)).toBe(true);
  expect(await readDays(visitorId)).toEqual([
    { day: "2126-12-26", count: 2 },
    { day: "2126-12-27", count: 1 },
  ]);
});
