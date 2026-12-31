import { Output, parsePartialJson, type UIMessageChunk } from "ai";
import { z } from "zod";
import { scorePrompt, verdictInstructions } from "@/lib/ai/prompts";
import type { Question } from "@/lib/schemas/question";
import {
  judgmentSchema,
  verdictSchema,
  type Judgment,
} from "@/lib/schemas/score";
import { toScore } from "@/lib/score";

/**
 * One request for the judgment and the feedback, so they can't disagree. The
 * model writes the judgment first, and then the feedback that follows from it.
 */
export function verdictRequest(question: Question, answer: string) {
  return {
    instructions: verdictInstructions(question),
    prompt: scorePrompt(answer),
    output: Output.object({ schema: verdictSchema }),
    // 500 for the judgment and 800 for the feedback.
    maxOutputTokens: 1300,
  };
}

/** Reads a verdict that is still being written. */
export async function readVerdict(json: string): Promise<{
  /** Set when the model has finished the judgment. */
  judgment?: Judgment;
  feedback: string;
}> {
  const { value, state } = await parsePartialJson(json);
  const fields = z.record(z.string(), z.unknown()).safeParse(value).data;
  if (!fields) return { feedback: "" };
  // The last field can be incomplete, so the judgment is ready only when the
  // feedback comes after it or the whole verdict is there.
  const isJudged =
    state === "successful-parse" || Object.keys(fields).at(-1) === "feedback";
  return {
    judgment: isJudged ? judgmentSchema.safeParse(fields).data : undefined,
    feedback: typeof fields.feedback === "string" ? fields.feedback : "",
  };
}

/** The judgment comes first, and the user doesn't see it. */
export async function hasFeedback(json: string) {
  return (await readVerdict(json)).feedback !== "";
}

/** Turns the JSON of a verdict into a score and the text of the feedback. */
export function verdictToMessage(keyPointCount: number) {
  let json = "";
  let sentLength = 0;
  let isScoreSent = false;

  return new TransformStream<UIMessageChunk, UIMessageChunk>({
    async transform(chunk, controller) {
      if (chunk.type !== "text-delta") return controller.enqueue(chunk);
      json += chunk.delta;
      const { judgment, feedback } = await readVerdict(json);
      if (judgment && !isScoreSent) {
        isScoreSent = true;
        const data = toScore(judgment, keyPointCount);
        controller.enqueue({ type: "data-score", data });
      }
      if (feedback.length > sentLength) {
        const delta = feedback.slice(sentLength);
        controller.enqueue({ ...chunk, delta });
        sentLength = feedback.length;
      }
    },
  });
}
