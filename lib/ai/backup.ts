import {
  APICallError,
  wrapLanguageModel,
  type LanguageModelMiddleware,
} from "ai";

type Model = ReturnType<typeof wrapLanguageModel>;

export const RETRY_DELAY_MS = 500;

/**
 * Calls `main`. If the provider is busy, tries `main` once more and then asks
 * `backup`. The callers' timeout and Stop cover all the calls together.
 */
export function withBackup(main: Model, backup: Model): Model {
  const middleware: LanguageModelMiddleware = {
    wrapGenerate: ({ doGenerate, params }) =>
      callWithBackup(
        doGenerate,
        () => backup.doGenerate(params),
        params.abortSignal,
      ),
    // Covers only errors before the reply starts. After that, a second model
    // would repeat text that the user has already read.
    wrapStream: ({ doStream, params }) =>
      callWithBackup(
        doStream,
        () => backup.doStream(params),
        params.abortSignal,
      ),
  };
  return wrapLanguageModel({ model: main, middleware });
}

async function callWithBackup<T>(
  callMain: () => PromiseLike<T>,
  callBackup: () => PromiseLike<T>,
  signal?: AbortSignal,
): Promise<T> {
  try {
    return await callMain();
  } catch (error) {
    if (!isBusy(error)) throw error;
    logBusy(error);
    // The quota doesn't come back in half a second, but each model has its own.
    if (error.statusCode === 429) return callBackup();
  }

  await new Promise((resolve) => setTimeout(resolve, RETRY_DELAY_MS));
  signal?.throwIfAborted();

  try {
    return await callMain();
  } catch (error) {
    if (!isBusy(error)) throw error;
    logBusy(error);
    return callBackup();
  }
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
