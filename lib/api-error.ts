import type { ErrorCode, ErrorResponse } from "@/lib/schemas/error";

// Statuses and messages from section 6 of docs/spec.md.
export const apiErrors: Record<ErrorCode, { status: number; message: string }> =
  {
    INVALID_REQUEST: {
      status: 400,
      message: "Something is wrong with this message. Check it and send again.",
    },
    SESSION_NOT_FOUND: {
      status: 404,
      message: "This session no longer exists. Start a new one.",
    },
    DAILY_LIMIT: {
      status: 429,
      message: "You reached today's limit. Come back tomorrow.",
    },
    AI_UNAVAILABLE: {
      status: 502,
      message: "The AI is busy. Try again in a minute.",
    },
    AI_BAD_FORMAT: {
      status: 502,
      message: "The score didn't come through. Try again.",
    },
    AI_TIMEOUT: { status: 504, message: "This takes too long. Try again." },
    INTERNAL_ERROR: {
      status: 500,
      message: "Something went wrong. Try again.",
    },
  };

export function errorResponse(code: ErrorCode) {
  const { status, message } = apiErrors[code];
  return Response.json({ error: { code, message } } satisfies ErrorResponse, {
    status,
  });
}
