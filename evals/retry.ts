import { setTimeout as wait } from "node:timers/promises";
import { APICallError } from "ai";

const BUSY_PAUSE_MS = 30_000;
const MAX_TRIES = 4;

/** Repeats a call while the model is busy. That says nothing about its quality. */
export async function retryWhenBusy<T>(call: () => Promise<T>): Promise<T> {
  for (let attempt = 1; ; attempt++) {
    try {
      return await call();
    } catch (error) {
      const reason = getBusyReason(error);
      if (reason) console.log(`Try ${attempt} failed: ${reason}`);
      if (!reason || attempt === MAX_TRIES) throw error;
      await wait(BUSY_PAUSE_MS);
    }
  }
}

function getBusyReason(error: unknown) {
  if (APICallError.isInstance(error) && error.isRetryable) {
    // The quota of the day comes back tomorrow, so waiting doesn't help.
    if (error.responseBody?.includes("requests per day")) return;
    return `status ${error.statusCode}`;
  }
  if (error instanceof Error && error.name === "TimeoutError") return "timeout";
}
