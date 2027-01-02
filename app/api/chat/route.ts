import {
  convertToModelMessages,
  createUIMessageStream,
  createUIMessageStreamResponse,
  generateId,
  streamText,
  toUIMessageStream,
  type ModelMessage,
  type TextStreamPart,
  type ToolSet,
  type UIMessageChunk,
} from "ai";
import { after } from "next/server";
import { GUIDED_MAIN_TIMEOUT_MS, type IsReadable } from "@/lib/ai/backup";
import { toErrorCode } from "@/lib/ai/error-code";
import { AI_TIMEOUT_MS, logProviderError } from "@/lib/ai/errors";
import { getModel, ModelConfigError } from "@/lib/ai/model";
import { feedbackInstructions } from "@/lib/ai/prompts";
import { readPlainReply, replyToMessage } from "@/lib/ai/reply-stream";
import {
  hasFeedback,
  readVerdict,
  verdictRequest,
  verdictToMessage,
} from "@/lib/ai/verdict";
import { errorResponse } from "@/lib/api-error";
import { countRequest } from "@/lib/daily-limit";
import { planGuidedReply } from "@/lib/guided-chat";
import { questions } from "@/lib/questions";
import {
  chatRequestSchema,
  type ChatRequest,
  type SessionStatus,
} from "@/lib/schemas/chat";
import type { ErrorCode } from "@/lib/schemas/error";
import type { Question } from "@/lib/schemas/question";
import type { Score } from "@/lib/schemas/score";
import { toScore } from "@/lib/score";
import {
  findSession,
  saveReply,
  saveUserMessage,
  saveWithReply,
  type NewReply,
  type SavedMessage,
} from "@/lib/sessions";
import { getMessageText } from "@/lib/ui-message";
import { renewVisitorId } from "@/lib/visitor";

// For a follow-up in the old way.
const MAX_OUTPUT_TOKENS = 800;

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = chatRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse("INVALID_REQUEST");

  const { questionId, sessionId, messages, guided, showAnswer } = parsed.data;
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
  const canSave =
    session && session.status !== "unavailable" && lastMessage !== undefined;
  const newMessage = canSave && {
    sessionId,
    question,
    message: { id: lastMessage.id, text: getMessageText(lastMessage) },
  };
  let savedMessage: SavedMessage | undefined;
  // Without a working database, the chat continues but isn't saved. "Show the
  // answer" is saved together with its reply.
  if (newMessage && !showAnswer) {
    const result = await saveUserMessage(visitorId, {
      ...newMessage,
      isNewSession: session.status === "missing",
      isFirstAnswer,
    });
    if (result === "missing") return errorResponse("SESSION_NOT_FOUND");
    if (result !== "unavailable") savedMessage = result;
  }
  const save = (reply: NewReply, score?: Score) => {
    if (savedMessage) return saveReply(visitorId, savedMessage, reply, score);
    return newMessage && showAnswer
      ? saveWithReply(visitorId, newMessage, reply)
      : undefined;
  };
  const isSaving = Boolean(savedMessage ?? (newMessage && showAnswer));

  const startedAt = Date.now();
  // One limit for all the AI calls of this message. The signal of the request
  // aborts when the user stops the reply or closes the page. On Vercel this
  // needs "supportsCancellation" in vercel.json.
  const abortSignal = AbortSignal.any([
    request.signal,
    AbortSignal.timeout(AI_TIMEOUT_MS),
  ]);

  let plan: ReplyPlan;
  try {
    plan = guided
      ? await planGuided(question, parsed.data, abortSignal)
      : await planOldWay(question, messages, isFirstAnswer);
  } catch (error) {
    if (request.signal.aborted) logEarlyEnd("stopped by user", startedAt);
    return errorResponse(
      request.signal.aborted ? "AI_UNAVAILABLE" : toErrorCode(error),
    );
  }

  try {
    const result = streamText({
      model: getModel(plan.isReadable, plan.mainTimeoutMs),
      ...plan.request,
      maxRetries: 0,
      abortSignal,
      onAbort: () =>
        logEarlyEnd(
          request.signal.aborted ? "stopped by user" : "AI_TIMEOUT",
          startedAt,
        ),
      onError: ({ error }) => logProviderError(error),
    });

    // Wait for the first text, so an earlier failure still gets its own status.
    const earlyError = await findErrorBeforeText(
      result.stream,
      plan.isReadable,
    );
    if (earlyError) return errorResponse(earlyError);

    // Each read of result.stream starts from the beginning.
    const chunks = toUIMessageStream({
      stream: result.stream,
      onError: () => "AI_UNAVAILABLE" satisfies ErrorCode,
    }).pipeThrough(timeoutToError());
    const reply = chunks.pipeThrough(plan.toMessage());

    const replyId = generateId();
    // Has its own copy of the stream, so it also works after the browser stops
    // reading.
    const replySaved = isSaving
      ? readRawReply(result.stream).then(async ({ raw, isDone }) => {
          const { score, ...reply } = await plan.read(raw, isDone);
          // True, because there is nothing to save.
          if (reply.text.trim() === "") return true;
          return save({ id: replyId, ...reply }, score);
        })
      : undefined;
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
          sendStatus(isSaving);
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

/** What to ask the model, and how its text becomes the reply. */
interface ReplyPlan {
  request: {
    instructions: string;
    prompt: string | ModelMessage[];
    output?: Parameters<typeof streamText>[0]["output"];
    maxOutputTokens: number;
  };
  isReadable: IsReadable;
  mainTimeoutMs?: number;
  toMessage: () => TransformStream<UIMessageChunk, UIMessageChunk>;
  /** What to save, complete or up to where the reply broke off. */
  read: (
    raw: string,
    isDone: boolean,
  ) => Promise<Omit<NewReply, "id"> & { score?: Score }>;
}

async function planGuided(
  question: Question,
  request: ChatRequest,
  abortSignal: AbortSignal,
): Promise<ReplyPlan> {
  const plan = await planGuidedReply(question, request, abortSignal);
  const { guide, read } = plan;
  return {
    request: plan.request,
    isReadable: async (raw) => (await read(raw, false)).text !== "",
    mainTimeoutMs: GUIDED_MAIN_TIMEOUT_MS,
    toMessage: () => replyToMessage(read, guide),
    read: async (raw, isDone) => ({ ...(await read(raw, isDone)), guide }),
  };
}

/** Until task 6.10: one call with the judgment and the feedback. */
async function planOldWay(
  question: Question,
  messages: ChatRequest["messages"],
  isFirstAnswer: boolean,
): Promise<ReplyPlan> {
  if (!isFirstAnswer) {
    return {
      request: {
        instructions: feedbackInstructions(question),
        prompt: await convertToModelMessages(messages),
        maxOutputTokens: MAX_OUTPUT_TOKENS,
      },
      isReadable: (text) => text !== "",
      toMessage: () => replyToMessage(readPlainReply),
      read: readPlainReply,
    };
  }
  const pointCount = question.keyPoints.length;
  return {
    request: verdictRequest(
      question,
      messages.map(getMessageText).join("\n\n"),
    ),
    isReadable: hasFeedback,
    toMessage: () => verdictToMessage(pointCount),
    read: async (raw) => {
      const { judgment, feedback } = await readVerdict(raw);
      const score = judgment && toScore(judgment, pointCount);
      return { text: feedback, score };
    },
  };
}

/** The text of the model. It isn't done if the reply broke off. */
async function readRawReply(
  stream: AsyncIterable<TextStreamPart<ToolSet>>,
): Promise<{ raw: string; isDone: boolean }> {
  let raw = "";
  let isDone = false;
  try {
    for await (const part of stream) {
      if (part.type === "text-delta") raw += part.text;
      if (part.type === "text-end") isDone = true;
    }
  } catch {
    // The stream for the browser logs the same error.
  }
  return { raw, isDone };
}

function logEarlyEnd(reason: string, startedAt: number) {
  console.info(`AI call ended early: ${reason}, ${Date.now() - startedAt} ms`);
}

async function findErrorBeforeText(
  stream: AsyncIterable<TextStreamPart<ToolSet>>,
  isReadable: IsReadable,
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
