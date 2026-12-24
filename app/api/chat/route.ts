import { APICallError, generateText } from "ai";
import { getModel, ModelConfigError } from "@/lib/ai/model";
import { chatRequestSchema, type ChatResponse } from "@/lib/schemas/chat";
import type { ErrorResponse } from "@/lib/schemas/error";

const AI_TIMEOUT_MS = 25_000;

export async function POST(request: Request) {
  const body = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) {
    return errorResponse(
      400,
      "INVALID_REQUEST",
      "Something is wrong with this message. Check it and send again.",
    );
  }

  const timeout = AbortSignal.timeout(AI_TIMEOUT_MS);
  try {
    const { text } = await generateText({
      model: getModel(),
      prompt: parsed.data.message,
      maxRetries: 0,
      abortSignal: timeout,
    });
    return Response.json({ reply: text } satisfies ChatResponse);
  } catch (error) {
    if (error instanceof ModelConfigError) {
      console.error(`INTERNAL_ERROR: ${error.message}`);
      return errorResponse(
        500,
        "INTERNAL_ERROR",
        "Something went wrong. Try again.",
      );
    }
    if (timeout.aborted) {
      console.error("AI_TIMEOUT");
      return errorResponse(
        504,
        "AI_TIMEOUT",
        "This takes too long. Try again.",
      );
    }
    // Don't log the error itself: it can contain the user's message.
    const status = APICallError.isInstance(error) ? error.statusCode : "none";
    console.error(`AI_UNAVAILABLE: provider status ${status}`);
    return errorResponse(
      502,
      "AI_UNAVAILABLE",
      "The AI is busy. Try again in a minute.",
    );
  }
}

function errorResponse(status: number, code: string, message: string) {
  return Response.json({ error: { code, message } } satisfies ErrorResponse, {
    status,
  });
}
