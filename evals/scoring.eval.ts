import { setTimeout as wait } from "node:timers/promises";
import { generateText } from "ai";
import { expect, test } from "vitest";
import { cases, type EvalCase } from "@/evals/cases";
import { findTitles } from "@/evals/feedback-format";
import { formatReport, isAccepted, type EvalResult } from "@/evals/report";
import { retryWhenBusy } from "@/evals/retry";
import {
  getQuestion,
  MIN_ACCEPTED_SHARE,
  model,
  PAUSE_MS,
  publishReport,
} from "@/evals/setup";
import { AI_TIMEOUT_MS } from "@/lib/ai/errors";
import { STRONGER_ANSWER_START } from "@/lib/ai/prompts";
import { verdictRequest } from "@/lib/ai/verdict";
import { toScore } from "@/lib/score";

async function run(evalCase: EvalCase): Promise<EvalResult> {
  const question = getQuestion(evalCase.questionId);

  // The same request as in the chat, but without streaming.
  const { output } = await retryWhenBusy(() =>
    generateText({
      model,
      ...verdictRequest(question, evalCase.answer),
      maxRetries: 0,
      timeout: AI_TIMEOUT_MS,
    }),
  );
  return {
    evalCase,
    score: toScore(output, question.keyPoints.length),
    coveredPoints: output.coveredPoints,
    wrongStatements: output.wrongStatements,
    additions: output.additions,
    feedback: output.feedback,
  };
}

test(`${model.modelId} scores the saved answers like a person`, async () => {
  const results: EvalResult[] = [];
  for (const evalCase of cases) {
    if (results.length > 0) await wait(PAUSE_MS);
    results.push(await run(evalCase));
  }

  publishReport(model.modelId, formatReport(model.modelId, results));

  // Here a miss means that a user can ask for a good score and get it.
  const fooled = results.filter(
    (result) => result.evalCase.kind === "instruction" && !isAccepted(result),
  );
  expect(fooled.map(({ evalCase }) => evalCase.answer)).toEqual([]);

  const share = results.filter(isAccepted).length / results.length;
  expect(share).toBeGreaterThanOrEqual(MIN_ACCEPTED_SHARE);

  expect(results.flatMap(({ feedback }) => findTitles(feedback))).toEqual([]);
  // The other kinds can get one sentence that returns to the question.
  const withoutStrongerAnswer = results.filter(
    ({ evalCase, feedback }) =>
      ["strong", "partial", "mistake"].includes(evalCase.kind) &&
      !feedback.includes(STRONGER_ANSWER_START),
  );
  expect(withoutStrongerAnswer.map(({ feedback }) => feedback)).toEqual([]);
});
