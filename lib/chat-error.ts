import { APICallError } from "ai";
import { apiErrors } from "@/lib/api-error";
import { errorCodeSchema, errorResponseSchema } from "@/lib/schemas/error";

/** The text that the user sees when a chat request fails. */
export function getChatErrorText(error: Error) {
  // fetch() rejects with a TypeError when there is no connection.
  if (error instanceof TypeError) {
    return "No connection. Check your internet and send again.";
  }
  if (APICallError.isInstance(error)) {
    return (
      readErrorBody(error.responseBody) ?? apiErrors.INTERNAL_ERROR.message
    );
  }
  // The stream failed after it started. The server sends the code as the text.
  const code = errorCodeSchema.safeParse(error.message).data;
  return apiErrors[code ?? "AI_UNAVAILABLE"].message;
}

function readErrorBody(body = "") {
  try {
    return errorResponseSchema.safeParse(JSON.parse(body)).data?.error.message;
  } catch {
    return undefined;
  }
}
