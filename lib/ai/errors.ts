import { APICallError } from "ai";

export const AI_TIMEOUT_MS = 25_000;

// Logs only the status. The whole error can contain the user's answer.
export function logProviderError(error: unknown) {
  const status = APICallError.isInstance(error) ? error.statusCode : "none";
  console.error(`AI_UNAVAILABLE: provider status ${status}`);
}
