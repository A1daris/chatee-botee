import { generateText, Output, type LanguageModel } from "ai";
import { AI_TIMEOUT_MS } from "@/lib/ai/errors";
import { scoreInstructions, scorePrompt } from "@/lib/ai/prompts";
import type { Question } from "@/lib/schemas/question";
import { judgmentSchema, type Judgment } from "@/lib/schemas/score";

const MAX_OUTPUT_TOKENS = 500;

/** Asks the model what an answer covers and what is wrong in it. */
export async function judgeAnswer(
  model: LanguageModel,
  question: Question,
  answer: string,
): Promise<Judgment> {
  const { output } = await generateText({
    model,
    instructions: scoreInstructions(question),
    prompt: scorePrompt(answer),
    output: Output.object({ schema: judgmentSchema }),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    maxRetries: 0,
    timeout: AI_TIMEOUT_MS,
  });
  return output;
}
