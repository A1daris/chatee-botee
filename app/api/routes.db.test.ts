import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as postChat } from "@/app/api/chat/route";
import { POST as postScore } from "@/app/api/score/route";
import { getDb } from "@/lib/db/client";
import { dailyRequests } from "@/lib/db/schema";
import { createTestVisitor } from "@/lib/db/testing/visitors";

const { cookieJar } = vi.hoisted(() => ({
  cookieJar: new Map<string, string>(),
}));

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      cookieJar.has(name) ? { name, value: cookieJar.get(name) } : undefined,
    set: (name: string, value: string) => cookieJar.set(name, value),
  }),
}));

beforeEach(() => {
  cookieJar.clear();
  vi.stubEnv("FAKE_AI", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
});

function request(body: unknown) {
  return new Request("http://localhost/api", {
    method: "POST",
    body: JSON.stringify(body),
  });
}

const questionId = "js-request-race-1";
const sendChat = () =>
  postChat(
    request({
      questionId,
      messages: [
        { id: "1", role: "user", parts: [{ type: "text", text: "My answer" }] },
      ],
    }),
  );
const sendScore = () => postScore(request({ questionId, answer: "My answer" }));

test("chat and score share the limit, also at the same time", async () => {
  const visitorId = createTestVisitor();
  cookieJar.set("visitor-id", visitorId);
  const day = new Date().toISOString().slice(0, 10);
  await getDb().insert(dailyRequests).values({ visitorId, day, count: 28 });

  const responses = await Promise.all([sendChat(), sendScore(), sendChat()]);

  const refused = responses.filter(({ status }) => status !== 200);
  expect(refused).toHaveLength(1);
  expect(refused[0]?.status).toBe(429);
  expect(await refused[0]?.json()).toMatchObject({
    error: { code: "DAILY_LIMIT" },
  });
});
