import { generateText, Output, type LanguageModel } from "ai";
import { AI_TIMEOUT_MS } from "@/lib/ai/errors";
import {
  messageInstructions,
  messagePrompt,
  scoreInstructions,
  scorePrompt,
  type TalkMessage,
} from "@/lib/ai/prompts";
import {
  writtenJudgmentSchema,
  type MessageJudgment,
} from "@/lib/schemas/guide";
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

/** What `judgeMessage` needs to know about a talk. */
export interface Talk {
  /** The last messages, the newest at the end. */
  messages: TalkMessage[];
  /** From the last guide. A first answer has none. */
  mistakes?: string[];
}

/**
 * Asks the model what the user's last message is, what it covers and what is
 * wrong in it. After Stop, there can be several messages since the last reply,
 * and they count as one.
 */
export async function judgeMessage(
  model: LanguageModel,
  question: Question,
  { messages, mistakes = [] }: Talk,
  /** For Stop, and for a time limit that also covers other calls. */
  abortSignal?: AbortSignal,
): Promise<MessageJudgment> {
  const start = messages.findLastIndex(({ role }) => role === "assistant") + 1;
  const { output } = await generateText({
    model,
    instructions: messageInstructions(question),
    prompt: messagePrompt({
      chat: messages.slice(0, start),
      mistakes,
      message: messages
        .slice(start)
        .map(({ text }) => text)
        .join("\n\n"),
    }),
    output: Output.object({ schema: writtenJudgmentSchema }),
    maxOutputTokens: MAX_OUTPUT_TOKENS,
    maxRetries: 0,
    timeout: AI_TIMEOUT_MS,
    abortSignal,
  });
  return {
    ...output,
    wrongStatements: output.wrongStatements
      // A number without an open mistake can't be a repetition.
      .filter(({ repeats }) => repeats === 0 || repeats > mistakes.length)
      .map(({ quote }) => quote),
  };
}
