import {
  APICallError,
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  streamText,
  toUIMessageStream,
  type TextStreamPart,
  type ToolSet,
  type UIMessageChunk,
} from "ai";
import { getModel, ModelConfigError } from "@/lib/ai/model";
import { feedbackInstructions } from "@/lib/ai/prompts";
import { errorResponse } from "@/lib/api-error";
import { countRequest } from "@/lib/daily-limit";
import { questions } from "@/lib/questions";
import { chatRequestSchema } from "@/lib/schemas/chat";
import type { ErrorCode } from "@/lib/schemas/error";

const AI_TIMEOUT_MS = 25_000;
const MAX_OUTPUT_TOKENS = 800;

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse("INVALID_REQUEST");

  const { questionId, messages } = parsed.data;
  const question = questions.find((q) => q.id === questionId);
  if (!question) return errorResponse("INVALID_REQUEST");

  if (!(await countRequest())) return errorResponse("DAILY_LIMIT");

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
      onError: ({ error }) => logProviderError(error),
    });

    // Wait for the first text, so an earlier failure still gets its own status.
    const earlyError = await findErrorBeforeText(result.stream);
    if (earlyError) return errorResponse(earlyError);

    // Each read of result.stream starts from the beginning.
    const reply = toUIMessageStream({
      stream: result.stream,
      onError: () => "AI_UNAVAILABLE" satisfies ErrorCode,
    }).pipeThrough(timeoutToError());

    return createUIMessageStreamResponse({
      // A lost connection to the provider makes the reply stream throw. This
      // wrapper sends the code to the browser instead of breaking the response.
      stream: createUIMessageStream({
        execute: ({ writer }) => writer.merge(reply),
        onError: (error) => {
          logProviderError(error);
          return "AI_UNAVAILABLE" satisfies ErrorCode;
        },
      }),
    });
  } catch (error) {
    const reason =
      error instanceof ModelConfigError ? error.message : "unexpected error";
    console.error(`INTERNAL_ERROR: ${reason}`);
    return errorResponse("INTERNAL_ERROR");
  }
}

// Logs only the status. The whole error can contain the user's answer.
function logProviderError(error: unknown) {
  const status = APICallError.isInstance(error) ? error.statusCode : "none";
  console.error(`AI_UNAVAILABLE: provider status ${status}`);
}

async function findErrorBeforeText(
  stream: AsyncIterable<TextStreamPart<ToolSet>>,
): Promise<ErrorCode | undefined> {
  try {
    for await (const part of stream) {
      if (part.type === "text-delta" && part.text !== "") return undefined;
      if (part.type === "error") return "AI_UNAVAILABLE";
      // Also happens when the user stops, but then nobody reads the response.
      if (part.type === "abort") return "AI_TIMEOUT";
    }
  } catch (error) {
    logProviderError(error);
    return "AI_UNAVAILABLE";
  }
  console.error("AI_UNAVAILABLE: the reply has no text");
  return "AI_UNAVAILABLE";
}

// The AI SDK ends a stream without an error after a timeout. Send the code, so
// the UI can show its message. After a stop, the browser no longer reads this.
function timeoutToError() {
  return new TransformStream<UIMessageChunk, UIMessageChunk>({
    transform(chunk, controller) {
      controller.enqueue(
        chunk.type === "abort"
          ? { type: "error", errorText: "AI_TIMEOUT" satisfies ErrorCode }
          : chunk,
      );
    },
  });
}
