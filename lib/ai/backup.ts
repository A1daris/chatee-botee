import {
  APICallError,
  wrapLanguageModel,
  type LanguageModelMiddleware,
} from "ai";

type Model = ReturnType<typeof wrapLanguageModel>;
type StreamResult = Awaited<ReturnType<Model["doStream"]>>;
type StreamPart =
  StreamResult["stream"] extends ReadableStream<infer Part> ? Part : never;

export const RETRY_DELAY_MS = 500;

/**
 * How long `main` can take, both tries together: to its first text in a stream,
 * or to its whole reply without one. It usually needs 3 to 7 seconds, and the
 * backup about 2, so this leaves enough of the 25 seconds in `AI_TIMEOUT_MS`.
 */
export const MAIN_TIMEOUT_MS = 12_000;

/**
 * Calls `main`. If the provider is busy, tries `main` once more and then asks
 * `backup`. A `main` that doesn't answer in time goes to `backup` at once. The
 * callers' timeout and Stop cover all the calls together.
 */
export function withBackup(main: Model, backup: Model): Model {
  const middleware: LanguageModelMiddleware = {
    wrapGenerate: ({ params }) =>
      callWithBackup(
        (abortSignal) => main.doGenerate({ ...params, abortSignal }),
        () => backup.doGenerate(params),
        params.abortSignal,
      ),
    // Covers only failures before the first text. After that, a second model
    // would repeat text that the user has already read.
    wrapStream: ({ params }) =>
      callWithBackup(
        async (abortSignal) =>
          waitForReply(await main.doStream({ ...params, abortSignal })),
        () => backup.doStream(params),
        params.abortSignal,
      ),
  };
  return wrapLanguageModel({ model: main, middleware });
}

async function callWithBackup<T>(
  callMain: (signal: AbortSignal) => PromiseLike<T>,
  callBackup: () => PromiseLike<T>,
  signal?: AbortSignal,
): Promise<T> {
  const limit = new AbortController();
  const timer = setTimeout(() => limit.abort(), MAIN_TIMEOUT_MS);
  const mainSignal = signal
    ? AbortSignal.any([signal, limit.signal])
    : limit.signal;

  try {
    return await callTwice(() => callMain(mainSignal), mainSignal);
  } catch (error) {
    signal?.throwIfAborted();
    if (limit.signal.aborted) {
      console.warn(`AI model is slow: no answer in ${MAIN_TIMEOUT_MS} ms`);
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

/** Waits for the first text, because a model can open a stream and then hang. */
async function waitForReply(result: StreamResult): Promise<StreamResult> {
  const [preview, stream] = result.stream.tee();
  const reader = preview.getReader();
  while (true) {
    const { done, value } = await reader.read();
    if (done || isReply(value)) break;
  }
  // Not awaited: it ends only when the other half of the stream ends too.
  void reader.cancel();
  return { ...result, stream };
}

function isReply(part: StreamPart) {
  if (part.type === "text-delta") return part.delta !== "";
  // Nothing more to wait for. The caller handles an error or an empty reply.
  return part.type === "error" || part.type === "finish";
}

// True for 408, 409, 429, 5xx and a failed connection. A wrong key or a wrong
// request fails in the same way on every model.
function isBusy(error: unknown): error is APICallError {
  return APICallError.isInstance(error) && error.isRetryable;
}

// Logs only the status. The whole error can contain the user's answer.
function logBusy({ statusCode = "none" }: { statusCode?: number | string }) {
  console.warn(`AI model is busy: provider status ${statusCode}`);
}
