import {
  generateText,
  NoObjectGeneratedError,
  NoOutputGeneratedError,
  Output,
} from "ai";
import { AI_TIMEOUT_MS, logProviderError } from "@/lib/ai/errors";
import { getModel, ModelConfigError } from "@/lib/ai/model";
import { scoreInstructions } from "@/lib/ai/prompts";
import { errorResponse } from "@/lib/api-error";
import { countRequest } from "@/lib/daily-limit";
import { questions } from "@/lib/questions";
import type { ErrorCode } from "@/lib/schemas/error";
import {
  judgmentSchema,
  scoreRequestSchema,
  type ScoreResponse,
} from "@/lib/schemas/score";
import { toScore } from "@/lib/score";

const MAX_OUTPUT_TOKENS = 500;

export async function POST(request: Request) {
  const body: unknown = await request.json().catch(() => null);
  const parsed = scoreRequestSchema.safeParse(body);
  if (!parsed.success) return errorResponse("INVALID_REQUEST");

  const { questionId, answer } = parsed.data;
  const question = questions.find((q) => q.id === questionId);
  if (!question) return errorResponse("INVALID_REQUEST");

  if (!(await countRequest())) return errorResponse("DAILY_LIMIT");

  try {
    const { output: judgment } = await generateText({
      model: getModel(),
      instructions: scoreInstructions(question),
      prompt: answer,
      output: Output.object({ schema: judgmentSchema }),
      maxOutputTokens: MAX_OUTPUT_TOKENS,
      maxRetries: 0,
      timeout: AI_TIMEOUT_MS,
    });
    const score = toScore(judgment, question.keyPoints.length);
    return Response.json({ score } satisfies ScoreResponse);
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
