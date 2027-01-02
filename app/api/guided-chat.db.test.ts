import { randomUUID } from "node:crypto";
import { APICallError } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { eq } from "drizzle-orm";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST } from "@/app/api/chat/route";
import {
  createFakeModel,
  FAKE_ANSWER,
  FAKE_FEEDBACK,
  FAKE_REPLY,
  getFakeQuestion,
} from "@/lib/ai/fake-model";
import * as aiModel from "@/lib/ai/model";
import { getDb } from "@/lib/db/client";
import { dailyRequests, sessions } from "@/lib/db/schema";
import { createTestVisitor } from "@/lib/db/testing/visitors";
import { restoreChat } from "@/lib/restore-chat";
import { guideSchema, type Guide } from "@/lib/schemas/guide";
import { readSession, saveReply, saveUserMessage } from "@/lib/sessions";
import type { ChatMessage } from "@/lib/ui-message";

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

let visitorId: string;

beforeEach(() => {
  cookieJar.clear();
  afterTasks.length = 0;
  visitorId = createTestVisitor();
  cookieJar.set("visitor-id", visitorId);
  vi.stubEnv("FAKE_AI", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

// It has 5 key points, so three of them make a 4.
const question = { id: "js-long-task-1", topic: "javascript" } as const;
const SHOW_ANSWER = "Show me the answer.";

/** What the browser keeps of a chat. */
interface Chat {
  sessionId: string;
  messages: ChatMessage[];
  guide?: Guide;
}

const newChat = (): Chat => ({ sessionId: randomUUID(), messages: [] });

function post(body: object, signal?: AbortSignal) {
  return POST(
    new Request("http://localhost/api", {
      method: "POST",
      body: JSON.stringify({ questionId: question.id, guided: true, ...body }),
      signal,
    }),
  );
}

const userMessage = (text: string, id: string = randomUUID()): ChatMessage => ({
  id,
  role: "user",
  parts: [{ type: "text", text }],
});

function parse(body: string) {
  const chunks = [...body.matchAll(/^data: (\{.*)$/gm)].map(([, json]) =>
    JSON.parse(json ?? ""),
  );
  const texts = new Map<string, string>();
  for (const { type, id, delta } of chunks) {
    if (type === "text-delta") texts.set(id, (texts.get(id) ?? "") + delta);
  }
  const [text = "", asked] = texts.values();
  const guide = chunks.find(({ type }) => type === "data-guide")?.data;
  return {
    id: chunks.find(({ type }) => type === "start")?.messageId as string,
    text,
    question: asked,
    guide: guide && guideSchema.parse(guide),
    saved: chunks
      .filter(({ type }) => type === "data-session")
      .map(({ data }) => data.saved),
    types: chunks.map(({ type }) => type as string),
  };
}

/** Sends a message like the browser, and returns the chat after the reply. */
async function send(chat: Chat, message: ChatMessage, more: object = {}) {
  const messages = [...chat.messages, message];
  const { sessionId, guide } = chat;
  const response = await post({ sessionId, messages, guide, ...more });
  const reply = parse(await response.text());
  await Promise.all(afterTasks.splice(0).map((task) => task()));
  const replyMessage: ChatMessage = {
    id: reply.id,
    role: "assistant",
    parts: [reply.text, reply.question].flatMap((text) =>
      text ? { type: "text" as const, text } : [],
    ),
  };
  return {
    response,
    reply,
    chat: {
      sessionId,
      messages: [...messages, replyMessage],
      guide: reply.guide,
    },
  };
}

async function play(texts: string[]) {
  let chat = newChat();
  for (const text of texts) chat = (await send(chat, userMessage(text))).chat;
  return chat;
}

async function readRatings(sessionId: string) {
  const [row] = await getDb()
    .select({
      last: sessions.correctness,
      first: sessions.firstCorrectness,
      firstClarity: sessions.firstClarity,
    })
    .from(sessions)
    .where(eq(sessions.id, sessionId));
  return row;
}

async function readSaved({ sessionId }: Chat, visitor = visitorId) {
  const session = await readSession(visitor, sessionId);
  if (typeof session === "string") throw new Error(`No session: ${session}`);
  return session;
}

test("a whole talk: the score grows, and the first one stays for the average", async () => {
  const first = await send(newChat(), userMessage("One"));
  expect(first.response.status).toBe(200);
  expect(first.reply).toMatchObject({
    text: FAKE_REPLY,
    question: getFakeQuestion(0),
    guide: { covered: [1], correctness: 2, step: 1, isFinished: false },
    saved: [true],
  });
  const { types } = first.reply;
  expect(types.indexOf("data-guide")).toBe(types.indexOf("text-start") - 1);

  // A question to the bot changes nothing, and the same question comes again.
  const asked = await send(first.chat, userMessage("What is a microtask?"));
  expect(asked.reply.guide).toEqual(first.reply.guide);
  expect(asked.reply.question).toBe(getFakeQuestion(0));

  const stuck = await send(asked.chat, userMessage("I don't know."));
  expect(stuck.reply.guide).toMatchObject({ covered: [1], step: 2 });
  expect(stuck.reply.question).toBe(getFakeQuestion(2));

  const second = await send(stuck.chat, userMessage("Two"));
  expect(second.reply.guide).toMatchObject({ covered: [1, 2], correctness: 3 });
  const third = await send(second.chat, userMessage("Three"));
  expect(third.reply).toMatchObject({
    question: undefined,
    guide: { covered: [1, 2, 3], correctness: 4, isFinished: true },
  });

  const saved = await readSaved(third.chat);
  expect(saved.messages.map(({ text }) => text)).toEqual([
    "One",
    FAKE_REPLY,
    "What is a microtask?",
    FAKE_REPLY,
    "I don't know.",
    FAKE_REPLY,
    "Two",
    FAKE_REPLY,
    "Three",
    FAKE_REPLY,
  ]);
  expect(saved.messages.at(-1)?.guide).toEqual(third.reply.guide);
  expect(await readRatings(third.chat.sessionId)).toEqual({
    last: 4,
    first: 2,
    firstClarity: 3,
  });
});

test("a talk that is restored goes on with the same guide and question", async () => {
  const before = await play(["One"]);
  const restored = restoreChat(await readSaved(before), true);
  const parts = restored.messages.at(-1)!.parts;
  expect(parts).toEqual([
    { type: "data-guide", data: before.guide },
    { type: "text", text: FAKE_REPLY },
    { type: "text", text: getFakeQuestion(0) },
  ]);

  const chat = { ...before, messages: restored.messages };
  const { reply } = await send(chat, userMessage("What is that?"));
  expect(reply.question).toBe(getFakeQuestion(0));
  expect(reply.guide).toEqual(before.guide);
});

test("Show the answer ends the talk, and then no message is judged", async () => {
  const talk = await play(["One"]);
  const shown = await send(talk, userMessage(SHOW_ANSWER), {
    showAnswer: true,
  });
  const guide = { ...talk.guide, isFinished: true, isAnswerShown: true };
  expect(shown.reply).toMatchObject({ text: FAKE_ANSWER, guide });
  expect(shown.reply.question).toBeUndefined();
  expect(shown.reply.saved).toEqual([true]);

  const model = createFakeModel();
  vi.spyOn(aiModel, "getModel").mockReturnValue(model as never);
  const after = await send(shown.chat, userMessage("Two"));
  expect(after.reply).toMatchObject({ text: FAKE_FEEDBACK, guide });
  expect(model.doGenerateCalls).toHaveLength(0);

  const saved = await readSaved(after.chat);
  expect(saved.messages.map(({ text }) => text)).toEqual([
    "One",
    FAKE_REPLY,
    SHOW_ANSWER,
    FAKE_ANSWER,
    "Two",
    FAKE_FEEDBACK,
  ]);
  expect(await readRatings(after.chat.sessionId)).toMatchObject({
    last: 2,
    first: 2,
  });
});

const busy = new APICallError({
  message: "quota",
  url: "https://example.com",
  requestBodyValues: {},
  statusCode: 429,
});
const fail = async () => {
  throw busy;
};

/** The fake model, but one of its two calls fails. */
function breakModel(
  calls: Partial<Pick<MockLanguageModelV4, "doGenerate" | "doStream">>,
) {
  vi.spyOn(console, "error").mockImplementation(() => {});
  return vi
    .spyOn(aiModel, "getModel")
    .mockReturnValue(Object.assign(createFakeModel(), calls) as never);
}

test("a failed Show the answer leaves nothing in the session", async () => {
  const talk = await play(["One"]);
  const mock = breakModel({ doStream: fail });
  const messages = [...talk.messages, userMessage(SHOW_ANSWER)];
  const response = await post({ ...talk, messages, showAnswer: true });
  expect(response.status).toBe(502);
  const saved = await readSaved(talk);
  expect(saved.messages).toHaveLength(2);
  expect(saved.messages.at(-1)?.guide?.isAnswerShown).toBe(false);

  // It works the next time.
  mock.mockRestore();
  const again = await send(talk, userMessage(SHOW_ANSWER), {
    showAnswer: true,
  });
  expect(again.reply.text).toBe(FAKE_ANSWER);
});

test.each([
  ["judgment", { doGenerate: fail }],
  ["reply", { doStream: fail }],
])(
  "if the model fails in the %s, the message stays and the score doesn't change",
  async (_, calls) => {
    const talk = await play(["One"]);
    const mock = breakModel(calls);
    const message = userMessage("Two");
    const messages = [...talk.messages, message];
    const response = await post({ ...talk, messages });
    expect(response.status).toBe(502);
    expect(await response.json()).toMatchObject({
      error: { code: "AI_UNAVAILABLE" },
    });
    const logs = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logs).not.toContain("Two");
    expect((await readSaved(talk)).messages.at(-1)?.text).toBe("Two");
    expect(await readRatings(talk.sessionId)).toMatchObject({ last: 2 });

    // The browser sends it again with the same id.
    mock.mockRestore();
    const again = await send(talk, message);
    expect(again.reply.guide?.correctness).toBe(3);
    expect((await readSaved(talk)).messages).toHaveLength(4);
  },
);

test("a judgment in the wrong format is AI_BAD_FORMAT", async () => {
  breakModel({
    doGenerate: async (options) => ({
      ...(await createFakeModel().doGenerate(options)),
      content: [{ type: "text", text: '{"kind":"praise"}' }],
    }),
  });
  const response = await post({ messages: [userMessage("One")] });
  expect(response.status).toBe(502);
  expect(await response.json()).toMatchObject({
    error: { code: "AI_BAD_FORMAT" },
  });
});

test("Stop keeps the guide and the text, and the model asks a new question", async () => {
  const chat = newChat();
  const browser = new AbortController();
  const messages = [userMessage("One")];
  const response = await post(
    { sessionId: chat.sessionId, messages },
    browser.signal,
  );
  const reader = response.body!.getReader();
  let seen = "";
  while (!seen.includes("text-delta")) {
    seen += new TextDecoder().decode((await reader.read()).value);
  }
  browser.abort();
  await reader.cancel();
  await Promise.all(afterTasks.splice(0).map((task) => task()));

  const saved = await readSaved(chat);
  const reply = saved.messages.at(-1)!;
  expect(FAKE_REPLY.startsWith(reply.text)).toBe(true);
  expect(reply.text).not.toBe("");
  expect(reply.text).not.toBe(FAKE_REPLY);
  expect(reply.question).toBeUndefined();
  expect(reply.guide?.covered).toEqual([1]);
  expect(await readRatings(chat.sessionId)).toMatchObject({
    last: 2,
    first: 2,
  });

  // There is no question to repeat.
  const restored = restoreChat(saved, true);
  const next = await send(
    { ...chat, messages: restored.messages, guide: reply.guide },
    userMessage("What do you mean?"),
  );
  expect(next.reply.question).toBe(getFakeQuestion(1));
});

test("a wrong guide or a wrong Show the answer is refused and not counted", async () => {
  const talk = await play(["One"]);
  const messages = [...talk.messages, userMessage("Two")];
  const { sessionId, guide } = talk;
  for (const body of [
    { guide: { ...guide, correctness: 6 } },
    { guide: { ...guide, covered: [1, 1] } },
    { guide: { ...guide, mistakes: ["a", "b", "c", "d"] } },
    { showAnswer: true },
    { showAnswer: true, guide, messages: [userMessage("Two")] },
    { showAnswer: true, guide, guided: false },
  ]) {
    const response = await post({ sessionId, messages, ...body });
    expect(response.status, JSON.stringify(body)).toBe(400);
  }
  const [day] = await getDb()
    .select({ count: dailyRequests.count })
    .from(dailyRequests)
    .where(eq(dailyRequests.visitorId, visitorId));
  expect(day?.count).toBe(1);
  expect((await readSaved(talk)).messages).toHaveLength(2);
});

test("the server never takes the correctness from the request", async () => {
  const talk = await play(["One"]);
  const guide = { ...talk.guide!, correctness: 5, isFinished: true };
  const { reply } = await send({ ...talk, guide }, userMessage("Hm?"));
  expect(reply.guide).toMatchObject({ correctness: 2, isFinished: false });
});

test("a first answer starts from nothing, whatever guide comes with it", async () => {
  const { guide } = await play(["One", "Two"]);
  const { reply } = await send({ ...newChat(), guide }, userMessage("One"));
  expect(reply.guide).toMatchObject({ covered: [1], correctness: 2 });
});

test("message 60 of a day gets a reply, and message 61 is over the limit", async () => {
  const day = new Date().toISOString().slice(0, 10);
  await getDb().insert(dailyRequests).values({ visitorId, day, count: 59 });
  // Two AI calls, but one message.
  const { response, chat } = await send(newChat(), userMessage("One"));
  expect(response.status).toBe(200);
  const messages = [...chat.messages, userMessage("Two")];
  const over = await post({ ...chat, messages });
  expect(over.status).toBe(429);
  expect(await over.json()).toMatchObject({ error: { code: "DAILY_LIMIT" } });
});

test("a later message that is sent again takes its score back", async () => {
  const talk = await play(["One"]);
  const second = userMessage("Two");
  const after = await send(talk, second);
  expect(await readRatings(talk.sessionId)).toMatchObject({ last: 3 });

  // The new try fails, so the last reply that is left is the first one.
  breakModel({ doGenerate: fail });
  await post({ ...talk, messages: [...talk.messages, second] });
  expect(after.chat.messages).toHaveLength(4);
  expect((await readSaved(talk)).messages).toHaveLength(3);
  expect(await readRatings(talk.sessionId)).toEqual({
    last: 2,
    first: 2,
    firstClarity: 3,
  });
});

test("in a chat from the old way, nothing is judged and the score stays", async () => {
  const sessionId = randomUUID();
  const base = { sessionId, question, isNewSession: false };
  const first = await saveUserMessage(visitorId, {
    ...base,
    message: { id: "u1", text: "Old answer" },
    isNewSession: true,
    isFirstAnswer: true,
  });
  if (typeof first === "string") throw new Error(first);
  const score = { correctness: 5, clarity: 4, fix: "Add an example." };
  await saveReply(visitorId, first, { id: "a1", text: "Old reply" }, score);

  const message = userMessage("More");
  const chat: Chat = {
    sessionId,
    messages: [
      userMessage("Old answer", "u1"),
      { ...userMessage("Old reply", "a1"), role: "assistant" },
    ],
  };
  // The second one is the same message, sent again.
  for (let i = 0; i < 2; i++) {
    const { reply } = await send(chat, message);
    expect(reply.text).toBe(FAKE_FEEDBACK);
    expect(reply.guide).toBeUndefined();
    const saved = await readSaved(chat);
    expect(saved.score).toEqual(score);
    expect(saved.messages).toHaveLength(4);
  }
});

test("two messages at the same time are both saved with their replies", async () => {
  const talk = await play(["One"]);
  const [a, b] = await Promise.all([
    send(talk, userMessage("Two")),
    send(talk, userMessage("I don't know.")),
  ]);
  expect([a.response.status, b.response.status]).toEqual([200, 200]);
  const saved = await readSaved(talk);
  expect(saved.messages.map(({ role }) => role)).toEqual([
    "user",
    "assistant",
    "user",
    "assistant",
    "user",
    "assistant",
  ]);
  // The list shows the ratings of the reply that is last in the chat.
  const last = saved.messages.at(-1)?.guide;
  expect(saved.score?.correctness).toBe(last?.correctness);
});

test("another visitor can't show the answer in this session", async () => {
  const talk = await play(["One"]);
  cookieJar.set("visitor-id", createTestVisitor());
  const messages = [...talk.messages, userMessage(SHOW_ANSWER)];
  const response = await post({ ...talk, messages, showAnswer: true });
  expect(response.status).toBe(404);
  expect((await readSaved(talk)).messages).toHaveLength(2);
});

test("without a session, the talk works and isn't saved", async () => {
  const response = await post({ messages: [userMessage("One")] });
  const reply = parse(await response.text());
  expect(reply.saved).toEqual([false]);
  expect(reply.guide?.correctness).toBe(2);
});
