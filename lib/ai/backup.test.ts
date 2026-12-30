import { APICallError, generateText, streamText } from "ai";
import { MockLanguageModelV4 } from "ai/test";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { RETRY_DELAY_MS, withBackup } from "@/lib/ai/backup";
import { createFakeModel, FAKE_FEEDBACK } from "@/lib/ai/fake-model";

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
