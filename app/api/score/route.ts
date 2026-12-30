import { NoObjectGeneratedError, NoOutputGeneratedError } from "ai";
import { AI_TIMEOUT_MS, logProviderError } from "@/lib/ai/errors";
import { judgeAnswer } from "@/lib/ai/judge";
import { getModel, ModelConfigError } from "@/lib/ai/model";
import { errorResponse } from "@/lib/api-error";
import { countRequest } from "@/lib/daily-limit";
import { questions } from "@/lib/questions";
import type { ErrorCode } from "@/lib/schemas/error";
import { scoreRequestSchema, type ScoreResponse } from "@/lib/schemas/score";
import { toScore } from "@/lib/score";
import { findSession, saveScore } from "@/lib/sessions";
import { ensureVisitorId } from "@/lib/visitor";

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = scoreRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse("INVALID_REQUEST");

  const { questionId, answer, sessionId } = parsed.data;
  const question = questions.find((q) => q.id === questionId);
  if (!question) return errorResponse("INVALID_REQUEST");

  const visitorId = await ensureVisitorId();
  const session = sessionId && (await findSession(visitorId, sessionId));
  if (session && session.status === "missing") {
    return errorResponse("SESSION_NOT_FOUND");
  }
  if (session && session.status === "found") {
    if (session.questionId !== questionId) {
      return errorResponse("INVALID_REQUEST");
    }
    // Needs no AI call, so it isn't counted.
    if (session.score) {
      return Response.json({
        score: session.score,
        saved: true,
      } satisfies ScoreResponse);
    }
  }

  if (!(await countRequest(visitorId))) return errorResponse("DAILY_LIMIT");

  try {
    const judgment = await judgeAnswer(getModel(), question, answer);
    const score = toScore(judgment, question.keyPoints.length);
    // Without a working database, the user still gets the score.
    const result =
      sessionId && session && session.status === "found"
        ? await saveScore(visitorId, sessionId, score)
        : "unavailable";
    return Response.json(
      (typeof result === "string"
        ? { score, saved: false }
        : { score: result, saved: true }) satisfies ScoreResponse,
    );
  } catch (error) {
    return errorResponse(toErrorCode(error));
  }
}

// Never logs the error itself. It can contain the user's answer.
function toErrorCode(error: unknown): ErrorCode {
  if (error instanceof ModelConfigError) {
    console.error(`INTERNAL_ERROR: ${error.message}`);
    return "INTERNAL_ERROR";
  }
  if (error instanceof Error && error.name === "TimeoutError") {
    console.error(`AI_TIMEOUT: no score in ${AI_TIMEOUT_MS} ms`);
    return "AI_TIMEOUT";
  }
  // The first is for output that doesn't match the schema, the second for a
  // reply without any text.
  if (
    NoObjectGeneratedError.isInstance(error) ||
    NoOutputGeneratedError.isInstance(error)
  ) {
    console.error("AI_BAD_FORMAT: the score doesn't match the schema");
    return "AI_BAD_FORMAT";
  }
  logProviderError(error);
  return "AI_UNAVAILABLE";
}
