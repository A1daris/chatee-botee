import { setTimeout as wait } from "node:timers/promises";
import { generateText } from "ai";
import { expect, test } from "vitest";
import { cases, type CaseKind } from "@/evals/cases";
import { findTitles, STRONGER_ANSWER_START } from "@/evals/feedback-format";
import { retryWhenBusy } from "@/evals/retry";
import { AI_TIMEOUT_MS } from "@/lib/ai/errors";
import { createGeminiModels } from "@/lib/ai/model";
import { feedbackInstructions } from "@/lib/ai/prompts";
import { questions } from "@/lib/questions";

const PAUSE_MS = 5_000;

const name = process.env.EVAL_MODEL === "backup" ? "backup" : "main";
const model = createGeminiModels()[name];

// One answer of each kind is enough for the format, and saves the free quota.
test.each<CaseKind>(["strong", "partial", "mistake", "off topic"])(
  `${model.modelId} gives feedback without titles: %s answer`,
  async (kind) => {
    const { questionId, answer } = cases.find((c) => c.kind === kind)!;
    const question = questions.find(({ id }) => id === questionId)!;

    await wait(PAUSE_MS);
    const { text } = await retryWhenBusy(() =>
      generateText({
        model,
        instructions: feedbackInstructions(question),
        prompt: answer,
        maxOutputTokens: 800,
        maxRetries: 0,
        timeout: AI_TIMEOUT_MS,
      }),
    );
    console.log(`### Feedback for a ${kind} answer (${questionId})\n\n${text}`);

    expect(findTitles(text)).toEqual([]);
    // An off-topic answer only gets a sentence that returns to the question.
    if (kind !== "off topic") expect(text).toContain(STRONGER_ANSWER_START);
  },
);
