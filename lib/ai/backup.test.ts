import {
  APICallError,
  generateText,
  simulateReadableStream,
  streamText,
} from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import {
  GUIDED_MAIN_TIMEOUT_MS,
  MAIN_TIMEOUT_MS,
  RETRY_DELAY_MS,
  withBackup,
} from "@/lib/ai/backup";
import { createFakeModel, FAKE_FEEDBACK } from "@/lib/ai/fake-model";
import { hasFeedback } from "@/lib/ai/verdict";

function providerError(statusCode: number) {
  return new APICallError({
    message: "My secret answer",
    url: "https://example.com",
    requestBodyValues: {},
    statusCode,
  });
}

/** Fails with each status in turn, and then answers. */
function createModel(...statusCodes: number[]) {
  const answer = createFakeModel();
  const failures = [...statusCodes];
  function failOr<T>(call: () => PromiseLike<T>) {
    const statusCode = failures.shift();
    if (statusCode) throw providerError(statusCode);
    return call();
  }
  return new MockLanguageModelV4({
    doGenerate: async (options) => failOr(() => answer.doGenerate(options)),
    doStream: async (options) => failOr(() => answer.doStream(options)),
  });
}

/** Never answers, but stops when the app cancels the call. */
function createSilentModel() {
  const wait = ({ abortSignal }: { abortSignal?: AbortSignal }) =>
    new Promise<never>((_resolve, reject) => {
      abortSignal?.addEventListener("abort", () => reject(abortSignal.reason));
    });
  return new MockLanguageModelV4({ doGenerate: wait, doStream: wait });
}

/** Sends `text` and then nothing more, until the app cancels the call. */
function createStuckModel(text?: string) {
  return new MockLanguageModelV4({
    doStream: async ({ abortSignal }) => ({
      stream: new ReadableStream({
        start(controller) {
          controller.enqueue({ type: "stream-start", warnings: [] });
          controller.enqueue({ type: "text-start", id: "1" });
          if (text) {
            controller.enqueue({ type: "text-delta", id: "1", delta: text });
          }
          abortSignal?.addEventListener("abort", () =>
            controller.error(abortSignal.reason),
          );
        },
      }),
    }),
  });
}

function ask(main: MockLanguageModelV4, backup: MockLanguageModelV4) {
  return generateText({
    model: withBackup(main, backup),
    prompt: "My secret answer",
    maxRetries: 0,
  });
}

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

test("a model that answers is called once, without the backup", async () => {
  const [main, backup] = [createModel(), createModel()];
  await ask(main, backup);
  expect(main.doGenerateCalls).toHaveLength(1);
  expect(backup.doGenerateCalls).toHaveLength(0);
});

test("a busy model gets a second try after a short wait", async () => {
  const [main, backup] = [createModel(503), createModel()];
  const reply = ask(main, backup);
  await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS - 1);
  expect(main.doGenerateCalls).toHaveLength(1);
  await vi.advanceTimersByTimeAsync(1);
  await reply;
  expect(main.doGenerateCalls).toHaveLength(2);
  expect(backup.doGenerateCalls).toHaveLength(0);
});

test("after two failures the backup gets the same request", async () => {
  const [main, backup] = [createModel(503, 500), createModel()];
  const reply = ask(main, backup);
  await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS);
  await reply;
  expect(main.doGenerateCalls).toHaveLength(2);
  expect(backup.doGenerateCalls).toHaveLength(1);
  expect(backup.doGenerateCalls[0]?.prompt).toEqual(
    main.doGenerateCalls[0]?.prompt,
  );
});

test("a used-up quota goes to the backup at once", async () => {
  const [main, backup] = [createModel(429), createModel()];
  await ask(main, backup);
  expect(main.doGenerateCalls).toHaveLength(1);
  expect(backup.doGenerateCalls).toHaveLength(1);
});

test("a wrong request is not repeated", async () => {
  const [main, backup] = [createModel(400), createModel()];
  await expect(ask(main, backup)).rejects.toMatchObject({ statusCode: 400 });
  expect(main.doGenerateCalls).toHaveLength(1);
  expect(backup.doGenerateCalls).toHaveLength(0);
});

test("if the backup is busy too, its error reaches the caller", async () => {
  const reply = ask(createModel(503, 503), createModel(500));
  const check = expect(reply).rejects.toMatchObject({ statusCode: 500 });
  await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS);
  await check;
});

test("a streamed reply can come from the backup too", async () => {
  const [main, backup] = [createModel(503, 503), createModel()];
  const { text } = streamText({
    model: withBackup(main, backup),
    prompt: "My answer",
    maxRetries: 0,
  });
  const check = expect(text).resolves.toBe(FAKE_FEEDBACK);
  await vi.runAllTimersAsync();
  await check;
  expect(backup.doStreamCalls).toHaveLength(1);
});

test("a model that never answers is stopped, and the backup answers", async () => {
  const [main, backup] = [createSilentModel(), createModel()];
  const onDone = vi.fn();
  const reply = ask(main, backup).finally(onDone);
  await vi.advanceTimersByTimeAsync(MAIN_TIMEOUT_MS - 1);
  expect(onDone).not.toHaveBeenCalled();
  expect(backup.doGenerateCalls).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(1);
  await reply;
  expect(main.doGenerateCalls).toHaveLength(1);
  expect(main.doGenerateCalls[0]?.abortSignal?.aborted).toBe(true);
  expect(backup.doGenerateCalls).toHaveLength(1);
  expect(backup.doGenerateCalls[0]?.abortSignal?.aborted).not.toBe(true);
});

test("a guided message gives the first model less time", async () => {
  const [main, backup] = [createSilentModel(), createModel()];
  const reply = generateText({
    model: withBackup(main, backup, undefined, GUIDED_MAIN_TIMEOUT_MS),
    prompt: "My secret answer",
    maxRetries: 0,
  });
  await vi.advanceTimersByTimeAsync(GUIDED_MAIN_TIMEOUT_MS - 1);
  expect(backup.doGenerateCalls).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(1);
  await reply;
  expect(backup.doGenerateCalls).toHaveLength(1);
});

test("both tries of the first model share one limit", async () => {
  const main = createSilentModel();
  const answer = main.doGenerate;
  let isFirst = true;
  main.doGenerate = async (options) => {
    if (!isFirst) return answer(options);
    isFirst = false;
    throw providerError(503);
  };
  const backup = createModel();
  const reply = ask(main, backup);
  await vi.advanceTimersByTimeAsync(MAIN_TIMEOUT_MS);
  await reply;
  expect(backup.doGenerateCalls).toHaveLength(1);
});

test.each([
  ["never opens", createSilentModel],
  ["opens and sends no text", createStuckModel],
])("a stream that %s goes to the backup", async (_name, create) => {
  const backup = createModel();
  const { text } = streamText({
    model: withBackup(create(), backup),
    prompt: "My answer",
    maxRetries: 0,
  });
  const check = expect(text).resolves.toBe(FAKE_FEEDBACK);
  await vi.runAllTimersAsync();
  await check;
  expect(backup.doStreamCalls).toHaveLength(1);
});

test("a reply that has started can take longer than the limit", async () => {
  const [main, backup] = [createStuckModel("Good "), createModel()];
  const { textStream } = streamText({
    model: withBackup(main, backup),
    prompt: "My answer",
    maxRetries: 0,
  });
  const reader = textStream.getReader();
  const first = reader.read();
  await vi.advanceTimersByTimeAsync(MAIN_TIMEOUT_MS * 2);
  expect(await first).toMatchObject({ value: "Good " });
  expect(main.doStreamCalls[0]?.abortSignal?.aborted).toBe(false);
  expect(backup.doStreamCalls).toHaveLength(0);
});

// A first answer starts with the judgment, which the user doesn't see.
const judgmentStart = '{"coveredPoints":[1,2],"wrongStatements":[],"clar';
const feedbackStart =
  '{"coveredPoints":[1],"clarity":3,"fix":"A","feedback":"Good ';

test.each([
  ["in the judgment goes to the backup", judgmentStart, 1],
  ["after the first feedback stays", feedbackStart, 0],
])("a first answer that hangs %s", async (_name, text, backupCalls) => {
  const [main, backup] = [createStuckModel(text), createModel()];
  const { textStream } = streamText({
    model: withBackup(main, backup, hasFeedback),
    prompt: "My answer",
    maxRetries: 0,
  });
  const first = textStream.getReader().read();
  await vi.advanceTimersByTimeAsync(MAIN_TIMEOUT_MS - 1);
  expect(backup.doStreamCalls).toHaveLength(0);
  await vi.advanceTimersByTimeAsync(MAIN_TIMEOUT_MS);
  expect(backup.doStreamCalls).toHaveLength(backupCalls);
  expect(main.doStreamCalls[0]?.abortSignal?.aborted).toBe(backupCalls === 1);
  // Nothing from the first model comes before the reply of the backup.
  const { value } = await first;
  expect(value).toBe(
    backupCalls === 1 ? FAKE_FEEDBACK.split(/(?<= )/)[0] : text,
  );
});

// Opens a stream, sends `text` and then fails inside the stream.
function createBreakingModel(text: string, statusCode: number) {
  return new MockLanguageModelV4({
    doStream: async () => ({
      stream: simulateReadableStream({
        chunks: [
          { type: "text-start", id: "1" },
          ...(text
            ? [{ type: "text-delta" as const, id: "1", delta: text }]
            : []),
          // Not an `APICallError`: the provider sends a plain object in a stream.
          {
            type: "error",
            error: {
              message: "The model failed",
              statusCode,
              isRetryable: statusCode >= 500,
            },
          },
        ],
      }),
    }),
  });
}

test.each([
  ["a first answer, in the judgment", judgmentStart, hasFeedback],
  ["a first answer, before any text", "", hasFeedback],
  ["a follow-up, before any text", "", undefined],
])(
  "a busy error in the stream gets a second try and then the backup: %s",
  async (_name, start, isReadable) => {
    const [main, backup] = [createBreakingModel(start, 503), createModel()];
    const { text } = streamText({
      model: withBackup(main, backup, isReadable),
      prompt: "My answer",
      maxRetries: 0,
    });
    const check = expect(text).resolves.toBe(FAKE_FEEDBACK);
    await vi.runAllTimersAsync();
    await check;
    expect(main.doStreamCalls).toHaveLength(2);
    expect(backup.doStreamCalls).toHaveLength(1);
  },
);

test.each([
  ["busy, after the first text", "Good ", 503],
  ["a wrong request, before any text", "", 400],
])(
  "an error in the stream doesn't call the backup: %s",
  async (_name, start, statusCode) => {
    const [main, backup] = [
      createBreakingModel(start, statusCode),
      createModel(),
    ];
    const onError = vi.fn();
    const { textStream } = streamText({
      model: withBackup(main, backup),
      prompt: "My answer",
      maxRetries: 0,
      onError,
    });
    const reply = Array.fromAsync(textStream);
    await vi.runAllTimersAsync();
    expect((await reply).join("")).toBe(start);
    expect(onError).toHaveBeenCalledWith({
      error: expect.objectContaining({ statusCode }),
    });
    expect(main.doStreamCalls).toHaveLength(1);
    expect(backup.doStreamCalls).toHaveLength(0);
  },
);

test("Stop while the first model is silent doesn't call the backup", async () => {
  const [main, backup] = [createSilentModel(), createModel()];
  const controller = new AbortController();
  const reply = generateText({
    model: withBackup(main, backup),
    prompt: "My answer",
    maxRetries: 0,
    abortSignal: controller.signal,
  });
  const check = expect(reply).rejects.toMatchObject({ name: "AbortError" });
  await vi.advanceTimersByTimeAsync(1_000);
  controller.abort();
  await check;
  expect(backup.doGenerateCalls).toHaveLength(0);
});

test("Stop during the wait ends the request", async () => {
  const [main, backup] = [createModel(503), createModel()];
  const controller = new AbortController();
  const reply = generateText({
    model: withBackup(main, backup),
    prompt: "My answer",
    maxRetries: 0,
    abortSignal: controller.signal,
  });
  const check = expect(reply).rejects.toMatchObject({ name: "AbortError" });
  await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS / 2);
  controller.abort();
  await vi.advanceTimersByTimeAsync(RETRY_DELAY_MS);
  await check;
  expect(main.doGenerateCalls).toHaveLength(1);
  expect(backup.doGenerateCalls).toHaveLength(0);
});

test("the log has the status, but not the answer", async () => {
  await ask(createModel(429), createModel());
  expect(console.warn).toHaveBeenCalledWith(
    "AI model is busy: provider status 429",
  );
});
