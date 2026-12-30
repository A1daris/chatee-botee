import { randomUUID } from "node:crypto";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as postChat } from "@/app/api/chat/route";
import { POST as postScore } from "@/app/api/score/route";
import { FAKE_FEEDBACK } from "@/lib/ai/fake-model";
import * as aiModel from "@/lib/ai/model";
import { getDb } from "@/lib/db/client";
import { dailyRequests, messages, sessions } from "@/lib/db/schema";
import { createTestVisitor } from "@/lib/db/testing/visitors";

const { cookieJar, afterTasks } = vi.hoisted(() => ({
  cookieJar: new Map<string, string>(),
  afterTasks: [] as (() => unknown)[],
}));

vi.mock("next/server", () => ({
  after: (task: () => unknown) => afterTasks.push(task),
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
  afterTasks.length = 0;
  vi.stubEnv("FAKE_AI", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

function request(body: unknown, signal?: AbortSignal) {
  return new Request("http://localhost/api", {
    method: "POST",
    body: JSON.stringify(body),
    signal,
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

/** What Vercel waits for before it stops the function. */
const finishAfterTasks = () => Promise.all(afterTasks.map((task) => task()));

function chatMessage(id: string, role: "user" | "assistant", text: string) {
  return { id, role, parts: [{ type: "text", text }] };
}

function readMessages(sessionId: string) {
  return getDb()
    .select({ id: messages.id, role: messages.role, text: messages.text })
    .from(messages)
    .where(eq(messages.sessionId, sessionId))
    .orderBy(asc(messages.position));
}

test("an answer, a follow-up and a stopped reply are saved in order", async () => {
  const visitorId = createTestVisitor();
  cookieJar.set("visitor-id", visitorId);
  const sessionId = randomUUID();
  const answer = chatMessage("u1", "user", "My answer");

  const first = await postChat(
    request({ questionId, sessionId, messages: [answer] }),
  );
  const body = await first.text();
  expect(body).toContain('"data":{"saved":true}');
  expect(body).not.toContain('"saved":false');
  const replyId = /"messageId":"([^"]+)"/.exec(body)?.[1] ?? "";
  // The browser gets this status before the first text.
  expect(body.indexOf("data-session")).toBeLessThan(body.indexOf("text-delta"));

  const reply = chatMessage(replyId, "assistant", FAKE_FEEDBACK);
  const browser = new AbortController();
  const second = await postChat(
    request(
      {
        questionId,
        sessionId,
        messages: [answer, reply, chatMessage("u2", "user", "Explain")],
      },
      browser.signal,
    ),
  );
  // The user reads the first text and presses Stop.
  const reader = second.body!.getReader();
  let seen = "";
  while (!seen.includes("text-delta")) {
    seen += new TextDecoder().decode((await reader.read()).value);
  }
  browser.abort();
  await reader.cancel();
  await finishAfterTasks();

  const saved = await readMessages(sessionId);
  expect(saved).toMatchObject([
    { id: "u1", role: "user", text: "My answer" },
    { id: replyId, role: "assistant", text: FAKE_FEEDBACK },
    { id: "u2", role: "user", text: "Explain" },
    { role: "assistant" },
  ]);
  const partial = saved[3]!.text;
  expect(partial).not.toBe("");
  expect(partial.length).toBeLessThan(FAKE_FEEDBACK.length);
  expect(FAKE_FEEDBACK.startsWith(partial)).toBe(true);
});

test("a reply without text isn't saved, but the user's message is", async () => {
  cookieJar.set("visitor-id", createTestVisitor());
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(aiModel, "getModel").mockReturnValue(
    new MockLanguageModelV4({
      doStream: async () => ({
        stream: simulateReadableStream({ chunks: [] }),
      }),
    }) as never,
  );
  const sessionId = randomUUID();
  const response = await postChat(
    request({
      questionId,
      sessionId,
      messages: [chatMessage("u1", "user", "My answer")],
    }),
  );
  expect(response.status).toBe(502);
  await finishAfterTasks();
  expect(await readMessages(sessionId)).toEqual([
    { id: "u1", role: "user", text: "My answer" },
  ]);
});

test("a wrong session is refused, isn't counted and changes nothing", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  const sessionId = randomUUID();
  await getDb()
    .insert(sessions)
    .values({ id: sessionId, visitorId, questionId, topic: "javascript" });
  const answer = chatMessage("u1", "user", "My answer");
  const followUp = [
    answer,
    chatMessage("a1", "assistant", "Reply"),
    chatMessage("u2", "user", "More"),
  ];
  const send = async (body: object) => {
    const response = await postChat(
      request({ questionId, sessionId, messages: [answer], ...body }),
    );
    return [response.status, (await response.json()).error.code];
  };

  cookieJar.set("visitor-id", otherVisitorId);
  expect(await send({})).toEqual([404, "SESSION_NOT_FOUND"]);
  expect(await send({ messages: followUp })).toEqual([
    404,
    "SESSION_NOT_FOUND",
  ]);
  cookieJar.set("visitor-id", visitorId);
  // A deleted session doesn't come back with a follow-up.
  expect(await send({ sessionId: randomUUID(), messages: followUp })).toEqual([
    404,
    "SESSION_NOT_FOUND",
  ]);
  expect(await send({ questionId: "js-long-task-1" })).toEqual([
    400,
    "INVALID_REQUEST",
  ]);

  expect(await readMessages(sessionId)).toEqual([]);
  for (const id of [visitorId, otherVisitorId]) {
    const days = await getDb()
      .select()
      .from(dailyRequests)
      .where(eq(dailyRequests.visitorId, id));
    expect(days).toEqual([]);
  }
});

test("if saving the reply fails, the browser gets saved: false at the end", async () => {
  const visitorId = createTestVisitor();
  cookieJar.set("visitor-id", visitorId);
  const sessionId = randomUUID();
  const response = await postChat(
    request({
      questionId,
      sessionId,
      messages: [chatMessage("u1", "user", "My answer")],
    }),
  );
  await getDb().delete(sessions).where(eq(sessions.id, sessionId));
  const body = await response.text();
  expect(body.indexOf('"saved":true')).toBeGreaterThan(-1);
  expect(body.indexOf('"saved":false')).toBeGreaterThan(
    body.lastIndexOf("text-delta"),
  );
});
