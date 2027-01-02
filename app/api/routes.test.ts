import { APICallError, simulateReadableStream } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { POST as postChat } from "@/app/api/chat/route";
import { POST as postScore } from "@/app/api/score/route";
import {
  GUIDED_MAIN_TIMEOUT_MS,
  MAIN_TIMEOUT_MS,
  withBackup,
} from "@/lib/ai/backup";
import { getModel } from "@/lib/ai/model";
import { countRequest } from "@/lib/daily-limit";
import { ensureVisitorId, renewVisitorId } from "@/lib/visitor";

vi.mock("@/lib/ai/model", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/ai/model")>()),
  getModel: vi.fn(),
}));
// It works only inside a real request.
vi.mock("next/server", () => ({ after: vi.fn() }));
vi.mock("@/lib/daily-limit", () => ({ countRequest: vi.fn() }));
vi.mock("@/lib/visitor", () => ({
  ensureVisitorId: vi.fn(),
  renewVisitorId: vi.fn(),
}));

type StreamResult = Awaited<ReturnType<MockLanguageModelV4["doStream"]>>;
type StreamPart =
  StreamResult["stream"] extends ReadableStream<infer Part> ? Part : never;

const usage = {
  inputTokens: {
    total: 1,
    noCache: 1,
    cacheRead: undefined,
    cacheWrite: undefined,
  },
  outputTokens: { total: 1, text: 1, reasoning: undefined },
};
const finishReason = { unified: "stop", raw: undefined } as const;
const fix = "Name the microtask queue.";
// The question in these tests has 6 key points.
const judgment = {
  coveredPoints: [1, 2, 3, 4],
  wrongStatements: [],
  clarity: 3,
  fix,
};
const providerError = new APICallError({
  message: "quota",
  url: "https://example.com",
  requestBodyValues: {},
  statusCode: 429,
});

// A first answer gets JSON: the judgment, and then the feedback.
const verdictJson = JSON.stringify({ ...judgment, feedback: "Good answer" });
const splitAt = verdictJson.indexOf('answer"');
const textStart: StreamPart[] = [
  { type: "text-start", id: "1" },
  { type: "text-delta", id: "1", delta: verdictJson.slice(0, splitAt) },
];
const textEnd: StreamPart[] = [
  { type: "text-delta", id: "1", delta: verdictJson.slice(splitAt) },
  { type: "text-end", id: "1" },
  { type: "finish", finishReason, usage },
];

function useStream(stream: ReadableStream<StreamPart>) {
  const model = new MockLanguageModelV4({ doStream: async () => ({ stream }) });
  vi.mocked(getModel).mockReturnValue(model as never);
  return model;
}

function useReply(text: string) {
  const model = new MockLanguageModelV4({
    doGenerate: async () => ({
      content: [{ type: "text", text }],
      finishReason,
      usage,
      warnings: [],
    }),
  });
  vi.mocked(getModel).mockReturnValue(model as never);
  return model;
}

/** A model that never answers, but stops when the app cancels the call. */
function useSilentModel() {
  const wait = ({ abortSignal }: { abortSignal?: AbortSignal }) =>
    new Promise<never>((_resolve, reject) => {
      abortSignal?.addEventListener("abort", () => reject(abortSignal.reason));
    });
  vi.mocked(getModel).mockReturnValue(
    new MockLanguageModelV4({ doGenerate: wait, doStream: wait }) as never,
  );
}

function useFailingModel() {
  const fail = async () => {
    throw providerError;
  };
  vi.mocked(getModel).mockReturnValue(
    new MockLanguageModelV4({ doGenerate: fail, doStream: fail }) as never,
  );
}

/** The AI SDK uses AbortSignal.timeout(), which fake timers don't control. */
function useFakeTimeout() {
  vi.useFakeTimers();
  vi.spyOn(AbortSignal, "timeout").mockImplementation((ms) => {
    const controller = new AbortController();
    const reason = new DOMException("Timed out", "TimeoutError");
    setTimeout(() => controller.abort(reason), ms);
    return controller.signal;
  });
}

function request(body: unknown, signal?: AbortSignal) {
  return new Request("http://localhost/api", {
    method: "POST",
    body: JSON.stringify(body),
    signal,
  });
}

const message = {
  id: "1",
  role: "user",
  parts: [{ type: "text", text: "My secret answer" }],
};
const sendChat = (questionId = "js-request-race-1") =>
  postChat(request({ questionId, messages: [message] }));
const sendScore = (questionId = "js-request-race-1") =>
  postScore(request({ questionId, answer: "My secret answer" }));

const routes = [
  ["chat", sendChat, postChat],
  ["score", sendScore, postScore],
] as const;

async function expectError(response: Response, status: number, code: string) {
  expect(response.status).toBe(status);
  expect(await response.json()).toMatchObject({ error: { code } });
}

beforeEach(() => {
  vi.mocked(countRequest).mockReset().mockResolvedValue(true);
  vi.mocked(getModel).mockReset();
  vi.mocked(ensureVisitorId).mockReset().mockResolvedValue("score-visitor");
  vi.mocked(renewVisitorId).mockReset().mockResolvedValue("chat-visitor");
  vi.spyOn(console, "error").mockImplementation(() => {});
  vi.spyOn(console, "info").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("chat streams the score and the feedback for a first answer", async () => {
  const model = useStream(
    simulateReadableStream({ chunks: [...textStart, ...textEnd] }),
  );
  const response = await sendChat();
  expect(response.status).toBe(200);
  expect(response.headers.get("content-type")).toContain("text/event-stream");
  const body = await response.text();
  expect(body).toContain('"delta":"Good "');
  expect(body).toContain('"delta":"answer"');
  expect(body).toContain(
    `{"type":"data-score","data":${JSON.stringify({ correctness: 4, clarity: 3, fix })}}`,
  );
  // The judgment itself stays on the server.
  expect(body).not.toContain("coveredPoints");
  expect(model.doStreamCalls[0]?.maxOutputTokens).toBe(1300);
});

test("chat answers a follow-up with plain text and no score", async () => {
  const model = useStream(
    simulateReadableStream({
      chunks: [
        { type: "text-start", id: "1" },
        { type: "text-delta", id: "1", delta: "Sure" },
        { type: "text-end", id: "1" },
        { type: "finish", finishReason, usage },
      ],
    }),
  );
  const reply = { ...message, id: "2", role: "assistant" };
  const response = await postChat(
    request({
      questionId: "js-request-race-1",
      messages: [message, reply, { ...message, id: "3" }],
    }),
  );
  const body = await response.text();
  expect(body).toContain('"delta":"Sure"');
  expect(body).not.toContain("data-score");
  expect(model.doStreamCalls[0]?.maxOutputTokens).toBe(800);
});

test("a first model that hangs in the judgment is replaced by the backup", async () => {
  useFakeTimeout();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const main = new MockLanguageModelV4({
    doStream: async ({ abortSignal }) => ({
      stream: new ReadableStream<StreamPart>({
        start(controller) {
          controller.enqueue({ type: "text-start", id: "1" });
          const delta = verdictJson.slice(0, 20);
          controller.enqueue({ type: "text-delta", id: "1", delta });
          abortSignal?.addEventListener("abort", () =>
            controller.error(abortSignal.reason),
          );
        },
      }),
    }),
  });
  const backup = new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({ chunks: [...textStart, ...textEnd] }),
    }),
  });
  vi.mocked(getModel).mockImplementation(
    (isReadable) => withBackup(main, backup, isReadable) as never,
  );

  const pending = sendChat();
  await vi.advanceTimersByTimeAsync(MAIN_TIMEOUT_MS - 1);
  expect(backup.doStreamCalls).toHaveLength(0);
  // The backup needs a moment too.
  await vi.advanceTimersByTimeAsync(100);
  const response = await pending;
  expect(response.status).toBe(200);
  const body = await response.text();
  expect(body.match(/"type":"data-score"/g)).toHaveLength(1);
  expect(body).toContain('"delta":"Good "');
  expect(body).toContain('"delta":"answer"');
  expect(main.doStreamCalls).toHaveLength(1);
  expect(backup.doStreamCalls).toHaveLength(1);
});

test("Stop cancels the AI request", async () => {
  // Never closes, like a reply that is still being written.
  const model = useStream(
    new ReadableStream({
      start(controller) {
        for (const part of textStart) controller.enqueue(part);
      },
    }),
  );
  const browser = new AbortController();
  const response = await postChat(
    request(
      { questionId: "js-request-race-1", messages: [message] },
      browser.signal,
    ),
  );
  expect(response.status).toBe(200);
  const aiSignal = model.doStreamCalls[0]?.abortSignal;
  expect(aiSignal?.aborted).toBe(false);

  browser.abort();
  expect(aiSignal?.aborted).toBe(true);
});

test("a judgment without feedback is AI_UNAVAILABLE", async () => {
  useStream(
    simulateReadableStream({
      chunks: [
        { type: "text-start", id: "1" },
        { type: "text-delta", id: "1", delta: JSON.stringify(judgment) },
        { type: "text-end", id: "1" },
        { type: "finish", finishReason, usage },
      ],
    }),
  );
  await expectError(await sendChat(), 502, "AI_UNAVAILABLE");
});

test("score calculates correctness from the AI's judgment", async () => {
  const model = useReply(JSON.stringify(judgment));
  const response = await sendScore();
  expect(response.status).toBe(200);
  expect(await response.json()).toEqual({
    score: { correctness: 4, clarity: 3, fix },
    saved: false,
  });
  expect(model.doGenerateCalls[0]?.maxOutputTokens).toBe(500);
});

test("a judgment that doesn't match the schema is AI_BAD_FORMAT", async () => {
  useReply(JSON.stringify({ ...judgment, clarity: 6 }));
  await expectError(await sendScore(), 502, "AI_BAD_FORMAT");
});

test.each(routes)(
  "%s: an invalid request is rejected and not counted",
  async (_name, send, post) => {
    await expectError(await send("unknown-id"), 400, "INVALID_REQUEST");
    await expectError(await post(request({})), 400, "INVALID_REQUEST");
    expect(countRequest).not.toHaveBeenCalled();
    expect(ensureVisitorId).not.toHaveBeenCalled();
    expect(renewVisitorId).not.toHaveBeenCalled();
  },
);

test("chat renews the visitor id, and score only makes sure there is one", async () => {
  useFailingModel();
  await sendChat();
  expect(renewVisitorId).toHaveBeenCalledOnce();
  expect(ensureVisitorId).not.toHaveBeenCalled();
  expect(countRequest).toHaveBeenLastCalledWith("chat-visitor");

  await sendScore();
  expect(renewVisitorId).toHaveBeenCalledOnce();
  expect(ensureVisitorId).toHaveBeenCalledOnce();
  expect(countRequest).toHaveBeenLastCalledWith("score-visitor");
});

test.each(routes)(
  "%s: over the limit, the AI is not called",
  async (_name, send) => {
    vi.mocked(countRequest).mockResolvedValue(false);
    await expectError(await send(), 429, "DAILY_LIMIT");
    expect(getModel).not.toHaveBeenCalled();
  },
);

test.each(routes)(
  "%s: a provider error is AI_UNAVAILABLE, still counts, and logs no answer",
  async (_name, send) => {
    useFailingModel();
    await expectError(await send(), 502, "AI_UNAVAILABLE");
    expect(countRequest).toHaveBeenCalledOnce();
    expect(console.error).toHaveBeenCalled();
    const logs = JSON.stringify(vi.mocked(console.error).mock.calls);
    expect(logs).not.toContain("secret");
  },
);

test.each(routes)(
  "%s: no answer in 25 seconds is AI_TIMEOUT",
  async (_name, send) => {
    useFakeTimeout();
    useSilentModel();
    const onDone = vi.fn();
    const pending = send().finally(onDone);
    await vi.advanceTimersByTimeAsync(24_999);
    expect(onDone).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    await expectError(await pending, 504, "AI_TIMEOUT");
  },
);

test.each(routes)(
  "%s: any other failure is INTERNAL_ERROR",
  async (_name, send) => {
    const { ModelConfigError } = await import("@/lib/ai/model");
    vi.mocked(getModel).mockImplementation(() => {
      throw new ModelConfigError("no key");
    });
    await expectError(await send(), 500, "INTERNAL_ERROR");
  },
);

test("a failure after the stream starts keeps the text and sends AI_UNAVAILABLE", async () => {
  useStream(
    simulateReadableStream({
      chunks: [...textStart, { type: "error", error: providerError }],
    }),
  );
  const response = await sendChat();
  expect(response.status).toBe(200);
  const body = await response.text();
  expect(body).toContain('"delta":"Good "');
  expect(body).toContain('"errorText":"AI_UNAVAILABLE"');
});

test("a timeout after the stream starts keeps the text and sends AI_TIMEOUT", async () => {
  useFakeTimeout();
  // Never closes, so only the timeout can end it.
  useStream(
    new ReadableStream({
      start(controller) {
        for (const part of textStart) controller.enqueue(part);
      },
    }),
  );
  const pending = sendChat();
  await vi.advanceTimersByTimeAsync(0);
  const response = await pending;
  expect(response.status).toBe(200);
  const body = response.text();
  await vi.advanceTimersByTimeAsync(25_000);
  expect(await body).toContain('"delta":"Good "');
  expect(await body).toContain('"errorText":"AI_TIMEOUT"');
});

test("one limit covers both calls of a guided message", async () => {
  useFakeTimeout();
  const judgment = {
    kind: "answer",
    coveredPoints: [1],
    wrongStatements: [],
    correctedMistakes: [],
    clarity: 3,
  };
  // The judgment takes 20 seconds, and the reply never comes.
  const model = new MockLanguageModelV4({
    doGenerate: async () => {
      await new Promise((resolve) => setTimeout(resolve, 20_000));
      return {
        content: [{ type: "text", text: JSON.stringify(judgment) }],
        finishReason,
        usage,
        warnings: [],
      };
    },
    doStream: ({ abortSignal }) =>
      new Promise<never>((_resolve, reject) => {
        abortSignal?.addEventListener("abort", () =>
          reject(abortSignal.reason),
        );
      }),
  });
  vi.mocked(getModel).mockReturnValue(model as never);

  const onDone = vi.fn();
  const pending = postChat(
    request({
      questionId: "js-request-race-1",
      messages: [message],
      guided: true,
    }),
  ).finally(onDone);
  await vi.advanceTimersByTimeAsync(24_999);
  expect(model.doStreamCalls).toHaveLength(1);
  expect(onDone).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
  await expectError(await pending, 504, "AI_TIMEOUT");
  // The first model gets less time than in the old way, because there are two calls.
  expect(vi.mocked(getModel).mock.calls.map(([, ms]) => ms)).toEqual([
    GUIDED_MAIN_TIMEOUT_MS,
    GUIDED_MAIN_TIMEOUT_MS,
  ]);
});
