import { wrapLanguageModel, type LanguageModelMiddleware } from "ai";

type Model = ReturnType<typeof wrapLanguageModel>;
type BusyError = { isRetryable: true; statusCode?: number };
type StreamResult = Awaited<ReturnType<Model["doStream"]>>;

/** Tells if the user can read something in the text of a stream so far. */
export type IsReadable = (text: string) => boolean | Promise<boolean>;

export const RETRY_DELAY_MS = 500;

/**
 * How long `main` can take, both tries together: to the first readable text in a
 * stream, or to its whole reply without one. It usually needs 1 to 7 seconds, and
 * the backup about 2, so this leaves enough of the 25 seconds in `AI_TIMEOUT_MS`.
 */
export const MAIN_TIMEOUT_MS = 12_000;

/** The same for each of the two calls of a guided message. */
export const GUIDED_MAIN_TIMEOUT_MS = 8_000;

/**
 * Calls `main`. If the provider is busy, tries `main` once more and then asks
 * `backup`. A `main` that doesn't answer in time goes to `backup` at once. The
 * callers' timeout and Stop cover all the calls together.
 */
export function withBackup(
  main: Model,
  backup: Model,
  isReadable: IsReadable = (text) => text !== "",
  mainTimeoutMs = MAIN_TIMEOUT_MS,
): Model {
  const middleware: LanguageModelMiddleware = {
    wrapGenerate: ({ params }) =>
      callWithBackup(
        (abortSignal) => main.doGenerate({ ...params, abortSignal }),
        () => backup.doGenerate(params),
        mainTimeoutMs,
        params.abortSignal,
      ),
    // Covers only failures before the first readable text. After that, a second
    // model would repeat text that the user has already read.
    wrapStream: ({ params }) =>
      callWithBackup(
        async (abortSignal) =>
          waitForReply(
            await main.doStream({ ...params, abortSignal }),
            isReadable,
          ),
        () => backup.doStream(params),
        mainTimeoutMs,
        params.abortSignal,
      ),
  };
  return wrapLanguageModel({ model: main, middleware });
}

async function callWithBackup<T>(
  callMain: (signal: AbortSignal) => PromiseLike<T>,
  callBackup: () => PromiseLike<T>,
  mainTimeoutMs: number,
  signal?: AbortSignal,
): Promise<T> {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), mainTimeoutMs);
  const mainSignal = signal
    ? AbortSignal.any([signal, limit.signal])
    : limit.signal;

  try {
    return await callTwice(() => callMain(mainSignal), mainSignal);
  } catch (error) {
    signal?.throwIfAborted();
    if (limit.signal.aborted) {
      console.warn(`AI model is slow: no answer in ${mainTimeoutMs} ms`);
    } else if (isBusy(error)) {
      logBusy(error);
    } else {
      throw error;
    }
  } finally {
    // A reply that has started can take longer.
    clearTimeout(timer);
  }
  return callBackup();
}

async function callTwice<T>(
  call: () => PromiseLike<T>,
  signal: AbortSignal,
): Promise<T> {
  try {
    return await call();
  } catch (error) {
    // The quota doesn't come back in half a second, but each model has its own.
    if (signal.aborted || !isBusy(error) || error.statusCode === 429) {
      throw error;
    }
    logBusy(error);
  }

  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  signal.throwIfAborted();
  return call();
}

/**
 * Waits for the first readable text, because a model can open a stream, or start
 * a judgment that the user doesn't see, and then hang.
 */
async function waitForReply(
  result: StreamResult,
  isReadable: IsReadable,
): Promise<StreamResult> {
  const [preview, stream] = result.stream.tee();
  const reader = preview.getReader();
  let text = "";
  while (true) {
    const { done, value } = await reader.read();
    // Nothing more to wait for. The caller handles an empty reply.
    if (done || value.type === "finish") break;
    // A provider can also fail in an open stream. The user has read nothing yet.
    if (value.type === "error") throw value.error;
    if (value.type !== "text-delta") continue;
    text += value.delta;
    if (await isReadable(text)) break;
  }
  // Not awaited: it ends only when the other half of the stream ends too.
  void reader.cancel();
  return { ...result, stream };
}

// True for 408, 409, 429, 5xx and a failed connection. A wrong key or a wrong
// request fails in the same way on every model. An error inside a stream isn't an
// `APICallError`, but it has the same two fields.
function isBusy(error: unknown): error is BusyError {
  return (
    typeof error === "object" &&
    error !== null &&
    "isRetryable" in error &&
    error.isRetryable === true
  );
}

// Logs only the status. The whole error can contain the user's answer.
function logBusy({ statusCode = "none" }: { statusCode?: number | string }) {
  console.warn(`AI model is busy: provider status ${statusCode}`);
}
