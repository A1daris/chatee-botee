import { randomUUID } from "node:crypto";
import { simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { asc, eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as postChat } from "@/app/api/chat/route";
import { POST as postScore } from "@/app/api/score/route";
import { DELETE as deleteSession } from "@/app/api/sessions/[id]/route";
import { GET as getSessions } from "@/app/api/sessions/route";
import { FAKE_FEEDBACK, FAKE_JUDGMENT } from "@/lib/ai/fake-model";
import * as aiModel from "@/lib/ai/model";
import { getDb } from "@/lib/db/client";
import { dailyRequests, messages, sessions } from "@/lib/db/schema";
import { questions } from "@/lib/questions";
import { toScore } from "@/lib/score";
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

const readScore = async (sessionId: string) => {
  const [score] = await getDb()
    .select({
      correctness: sessions.correctness,
      clarity: sessions.clarity,
      fix: sessions.fix,
    })
    .from(sessions)
    .where(eq(sessions.id, sessionId));
  return score;
};

const countRequests = async (visitorId: string) => {
  const [day] = await getDb()
    .select({ count: dailyRequests.count })
    .from(dailyRequests)
    .where(eq(dailyRequests.visitorId, visitorId));
  return day?.count ?? 0;
};

const noScore = { correctness: null, clarity: null, fix: null };

async function createSession(visitorId: string) {
  const id = randomUUID();
  await getDb()
    .insert(sessions)
    .values({ id, visitorId, questionId, topic: "javascript" });
  return id;
}

test("the saved score is the one that the browser gets with the feedback", async () => {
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
  const body = await response.text();
  await finishAfterTasks();
  const sent = /"type":"data-score","data":(\{[^}]*\})/.exec(body)?.[1] ?? "";
  const saved = await readScore(sessionId);
  expect(saved).toEqual(JSON.parse(sent));

  // The same score again, without an AI call and without counting.
  const getModel = vi.spyOn(aiModel, "getModel");
  const again = await postScore(
    request({ questionId, sessionId, answer: "My answer" }),
  );
  expect(await again.json()).toEqual({ score: saved, saved: true });
  expect(getModel).not.toHaveBeenCalled();
  expect(await countRequests(visitorId)).toBe(1);
});

test("a requested score is saved in the session", async () => {
  const visitorId = createTestVisitor();
  cookieJar.set("visitor-id", visitorId);
  const sessionId = await createSession(visitorId);
  const response = await postScore(
    request({ questionId, sessionId, answer: "My answer" }),
  );
  // This question has 6 key points.
  const score = toScore(FAKE_JUDGMENT, 6);
  expect(await response.json()).toEqual({ score, saved: true });
  expect(await readScore(sessionId)).toEqual(score);
});

test("a score for a wrong session is refused, isn't counted and changes nothing", async () => {
  const visitorId = createTestVisitor();
  const otherVisitorId = createTestVisitor();
  const sessionId = await createSession(visitorId);
  const send = async (body: object) => {
    const response = await postScore(
      request({ questionId, sessionId, answer: "My answer", ...body }),
    );
    return [response.status, (await response.json()).error?.code];
  };

  cookieJar.set("visitor-id", otherVisitorId);
  expect(await send({})).toEqual([404, "SESSION_NOT_FOUND"]);
  cookieJar.set("visitor-id", visitorId);
  expect(await send({ sessionId: randomUUID() })).toEqual([
    404,
    "SESSION_NOT_FOUND",
  ]);
  expect(await send({ questionId: "js-long-task-1" })).toEqual([
    400,
    "INVALID_REQUEST",
  ]);

  expect(await readScore(sessionId)).toEqual(noScore);
  expect(await countRequests(visitorId)).toBe(0);
  expect(await countRequests(otherVisitorId)).toBe(0);
});

test("the session list has only the fields for the browser", async () => {
  const visitorId = createTestVisitor();
  const [scoredId, removedId] = [randomUUID(), randomUUID()];
  const updatedAt = new Date();
  const earlier = new Date(updatedAt.getTime() - 60_000);
  await getDb()
    .insert(sessions)
    .values([
      {
        id: scoredId,
        visitorId,
        questionId,
        topic: "javascript",
        correctness: 4,
        clarity: 3,
        fix: "Add an example.",
        updatedAt,
      },
      {
        id: removedId,
        visitorId,
        questionId: "removed-question",
        topic: "react",
        updatedAt: earlier,
      },
    ]);

  cookieJar.set("visitor-id", visitorId);
  const response = await getSessions();
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  // toEqual also fails for an extra field, such as `keyPoints`.
  expect(await response.json()).toEqual({
    sessions: [
      {
        id: scoredId,
        topic: "javascript",
        question: questions.find(({ id }) => id === questionId)?.text,
        updatedAt: updatedAt.toISOString(),
        score: { correctness: 4, clarity: 3 },
      },
      {
        id: removedId,
        topic: "react",
        question: null,
        updatedAt: earlier.toISOString(),
        score: null,
      },
    ],
  });

  // Without a cookie the list is empty, and reading it doesn't create one.
  cookieJar.clear();
  expect(await (await getSessions()).json()).toEqual({ sessions: [] });
  expect(cookieJar.size).toBe(0);
});

test("without a database, the session list is an error and not empty", async () => {
  cookieJar.set("visitor-id", randomUUID());
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(getDb().$client, "query").mockImplementation(() =>
    Promise.reject(new Error("The connection is lost")),
  );

  const response = await getSessions();
  expect(response.status).toBe(500);
  expect(await response.json()).toMatchObject({
    error: { code: "INTERNAL_ERROR" },
  });
});

test("a delete needs the right visitor and a working database", async () => {
  const visitorId = createTestVisitor();
  const id = randomUUID();
  await getDb()
    .insert(sessions)
    .values({ id, visitorId, questionId, topic: "javascript" });
  const sendDelete = (id: string) =>
    deleteSession(new Request("http://localhost/api", { method: "DELETE" }), {
      params: Promise.resolve({ id }),
    });
  const expectError = async (id: string, status: number, code: string) => {
    const response = await sendDelete(id);
    expect(response.status).toBe(status);
    expect(await response.json()).toMatchObject({ error: { code } });
  };

  await expectError(id, 404, "SESSION_NOT_FOUND"); // no cookie
  cookieJar.set("visitor-id", randomUUID());
  await expectError(id, 404, "SESSION_NOT_FOUND"); // another visitor
  cookieJar.set("visitor-id", visitorId);
  await expectError("not-a-uuid", 404, "SESSION_NOT_FOUND");
  await expectError(randomUUID(), 404, "SESSION_NOT_FOUND");

  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(getDb().$client, "query").mockImplementation(() =>
    Promise.reject(new Error("The connection is lost")),
  );
  await expectError(id, 500, "INTERNAL_ERROR");
  expect(JSON.stringify(log.mock.calls)).not.toContain(id);
  vi.restoreAllMocks();

  const response = await sendDelete(id);
  expect(response.status).toBe(204);
  expect(await response.text()).toBe("");
  expect(await (await getSessions()).json()).toEqual({ sessions: [] });
});
