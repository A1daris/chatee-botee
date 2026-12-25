import {
  APICallError,
  convertToModelMessages,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
} from "ai";
import { getModel, ModelConfigError } from "@/lib/ai/model";
import { feedbackInstructions } from "@/lib/ai/prompts";
import { apiErrors, errorResponse } from "@/lib/api-error";
import { questions } from "@/lib/questions";
import { chatRequestSchema } from "@/lib/schemas/chat";

const AI_TIMEOUT_MS = 25_000;
const MAX_OUTPUT_TOKENS = 800;

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse("INVALID_REQUEST");

  const { questionId, messages } = parsed.data;
  const question = questions.find((q) => q.id === questionId);
  if (!question) return errorResponse("INVALID_REQUEST");

  const startedAt = Date.now();
  try {
    const result = streamText({
      model: getModel(),
      instructions: feedbackInstructions(question),
      messages: await convertToModelMessages(messages),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxRetries: 0,
      timeout: AI_TIMEOUT_MS,
      // Aborts when the user stops the reply or closes the page. On Vercel this
      // needs "supportsCancellation" in vercel.json.
      abortSignal: request.signal,
      onAbort: () => {
        const reason = request.signal.aborted
          ? "stopped by user"
          : "AI_TIMEOUT";
        console.info(
          `AI call ended early: ${reason}, ${Date.now() - startedAt} ms`,
        );
      },
      // Replaces the default, which logs the whole error. It can contain the
      // user's answer.
      onError: ({ error }) => {
        const status = APICallError.isInstance(error)
          ? error.statusCode
          : "none";
        console.error(`AI_UNAVAILABLE: provider status ${status}`);
      },
    });
    return createUIMessageStreamResponse({
      stream: toUIMessageStream({
        stream: result.stream,
        onError: () => apiErrors.AI_UNAVAILABLE.message,
      }),
    });
  } catch (error) {
    const reason =
      error instanceof ModelConfigError ? error.message : "unexpected error";
    console.error(`INTERNAL_ERROR: ${reason}`);
    return errorResponse("INTERNAL_ERROR");
  }
}
