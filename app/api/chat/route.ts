import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  streamText,
  toUIMessageStream,
  type TextStreamPart,
  type ToolSet,
  type UIMessageChunk,
} from "ai";
import { after } from "next/server";
import { AI_TIMEOUT_MS, logProviderError } from "@/lib/ai/errors";
import { getModel, ModelConfigError } from "@/lib/ai/model";
import { feedbackInstructions } from "@/lib/ai/prompts";
import {
  readVerdict,
  verdictRequest,
  verdictToMessage,
} from "@/lib/ai/verdict";
import { errorResponse } from "@/lib/api-error";
import { countRequest } from "@/lib/daily-limit";
import { questions } from "@/lib/questions";
import { chatRequestSchema, type SessionStatus } from "@/lib/schemas/chat";
import type { ErrorCode } from "@/lib/schemas/error";
import type { Score } from "@/lib/schemas/score";
import { toScore } from "@/lib/score";
import {
  findSession,
  saveReply,
  saveUserMessage,
  type SavedMessage,
} from "@/lib/sessions";
import { getMessageText } from "@/lib/ui-message";
import { renewVisitorId } from "@/lib/visitor";

// For a follow-up. A first answer has its limit in lib/ai/verdict.ts.
const MAX_OUTPUT_TOKENS = 800;

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse("INVALID_REQUEST");

  const { questionId, sessionId, messages } = parsed.data;
  const question = questions.find((q) => q.id === questionId);
  if (!question) return errorResponse("INVALID_REQUEST");

  const visitorId = await renewVisitorId();
  // Without a reply before it, the message is an answer to judge. A user who
  // pressed Stop before the first text can have sent more than one.
  const isFirstAnswer = messages.every(({ role }) => role === "user");

  const session = sessionId && (await findSession(visitorId, sessionId));
  // Only a first answer creates a session, so a deleted one doesn't come back.
  if (
    session &&
    session.status === "missing" &&
    (session.isTaken || !isFirstAnswer)
  ) {
    return errorResponse("SESSION_NOT_FOUND");
  }
  if (
    session &&
    session.status === "found" &&
    session.questionId !== questionId
  ) {
    return errorResponse("INVALID_REQUEST");
  }

  if (!(await countRequest(visitorId))) return errorResponse("DAILY_LIMIT");

  const lastMessage = messages.at(-1);
  let savedMessage: SavedMessage | undefined;
  // Without a working database, the chat continues but isn't saved.
  if (session && session.status !== "unavailable" && lastMessage) {
    const result = await saveUserMessage(visitorId, {
      sessionId,
      question,
      message: { id: lastMessage.id, text: getMessageText(lastMessage) },
      isNewSession: session.status === "missing",
      isFirstAnswer,
    });
    if (result === "missing") return errorResponse("SESSION_NOT_FOUND");
    if (result !== "unavailable") savedMessage = result;
  }

  const startedAt = Date.now();
  try {
    const result = streamText({
      model: getModel(),
      ...(isFirstAnswer
        ? verdictRequest(question, messages.map(getMessageText).join("\n\n"))
        : {
            instructions: feedbackInstructions(question),
            messages: await convertToModelMessages(messages),
            maxOutputTokens: MAX_OUTPUT_TOKENS,
          }),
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
    const earlyError = await findErrorBeforeText(
      result.stream,
      async (text) =>
        (isFirstAnswer ? (await readVerdict(text)).feedback : text) !== "",
    );
    if (earlyError) return errorResponse(earlyError);

    // Each read of result.stream starts from the beginning.
    const chunks = toUIMessageStream({
      stream: result.stream,
      onError: () => "AI_UNAVAILABLE" satisfies ErrorCode,
    }).pipeThrough(timeoutToError());
    const reply = isFirstAnswer
      ? chunks.pipeThrough(verdictToMessage(question.keyPoints.length))
      : chunks;

    const replyId = generateId();
    // Has its own copy of the stream, so it also works after the browser stops
    // reading.
    const replySaved =
      savedMessage &&
      readReply(
        result.stream,
        isFirstAnswer ? question.keyPoints.length : undefined,
      ).then(
        ({ text, score }) =>
          text.trim() === "" ||
          saveReply(visitorId, savedMessage, { id: replyId, text }, score),
      );
    // Vercel can stop the function when the browser disconnects. This keeps it
    // running until the reply is saved.
    after(() => replySaved);

    return createUIMessageStreamResponse({
      // A lost connection to the provider makes the reply stream throw. This
      // wrapper sends the code to the browser instead of breaking the response.
      stream: createUIMessageStream({
        generateId: () => replyId,
        execute: async ({ writer }) => {
          const sendStatus = (saved: boolean) =>
            writer.write({
              type: "data-session",
              data: { saved } satisfies SessionStatus,
              transient: true,
            });
          sendStatus(savedMessage !== undefined);
          writer.merge(reply);
          if ((await replySaved) === false) sendStatus(false);
        },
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

/**
 * The text that the user can read, complete or up to where it broke off, and
 * the score of a first answer. A reply without a `keyPointCount` has no score.
 */
async function readReply(
  stream: AsyncIterable<TextStreamPart<ToolSet>>,
  keyPointCount: number | undefined,
): Promise<{ text: string; score?: Score }> {
  let text = "";
  try {
    for await (const part of stream) {
      if (part.type === "text-delta") text += part.text;
    }
  } catch {
    // The stream for the browser logs the same error.
  }
  if (keyPointCount === undefined) return { text };
  const { judgment, feedback } = await readVerdict(text);
  return {
    text: feedback,
    score: judgment && toScore(judgment, keyPointCount),
  };
}

async function findErrorBeforeText(
  stream: AsyncIterable<TextStreamPart<ToolSet>>,
  /** True when the user can read something in the text so far. */
  isReadable: (text: string) => Promise<boolean>,
): Promise<ErrorCode | undefined> {
  let text = "";
  try {
    for await (const part of stream) {
      if (part.type === "text-delta") {
        text += part.text;
        if (await isReadable(text)) return undefined;
      }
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
