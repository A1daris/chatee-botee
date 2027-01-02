import { NoObjectGeneratedError, NoOutputGeneratedError } from "ai";
import { AI_TIMEOUT_MS, logProviderError } from "@/lib/ai/errors";
import { ModelConfigError } from "@/lib/ai/model";
import type { ErrorCode } from "@/lib/schemas/error";

/**
 * The code for a failed AI call that gives a judgment. It never logs the error
 * itself, because that can contain the user's answer.
 */
export function toErrorCode(error: unknown): ErrorCode {
  if (error instanceof ModelConfigError) {
    console.error(`INTERNAL_ERROR: ${error.message}`);
    return "INTERNAL_ERROR";
  }
  if (error instanceof Error && error.name === "TimeoutError") {
    console.error(`AI_TIMEOUT: no judgment in ${AI_TIMEOUT_MS} ms`);
    return "AI_TIMEOUT";
  }
  // The first is for output that doesn't match the schema, the second for a
  // reply without any text.
  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error)
  ) {
    console.error("AI_BAD_FORMAT: the judgment doesn't match the schema");
    return "AI_BAD_FORMAT";
  }
  logProviderError(error);
  return "AI_UNAVAILABLE";
}
