import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { APICallError } from "ai";
import { expect, test } from "vitest";
import { cases, type EvalCase } from "@/evals/cases";
import { formatReport, isAccepted, type EvalResult } from "@/evals/report";
import { judgeAnswer } from "@/lib/ai/judge";
import { createGeminiModels } from "@/lib/ai/model";
import { questions } from "@/lib/questions";
import { toScore } from "@/lib/score";

// A model doesn't answer the same way each time, so one miss isn't a failure.
const MIN_ACCEPTED_SHARE = 0.9;
// The free tier limits the requests per minute.
const PAUSE_MS = 5_000;
const BUSY_PAUSE_MS = 30_000;
const MAX_TRIES = 4;

const name = process.env.EVAL_MODEL === "backup" ? "backup" : "main";
const model = createGeminiModels()[name];

async function run(evalCase: EvalCase): Promise<EvalResult> {
  const question = questions.find(({ id }) => id === evalCase.questionId);
  if (!question) throw new Error(`Unknown question ${evalCase.questionId}`);

  for (let attempt = 1; ; attempt++) {
    try {
      const judgment = await judgeAnswer(model, question, evalCase.answer);
      return {
        evalCase,
        score: toScore(judgment, question.keyPoints.length),
        wrongStatements: judgment.wrongStatements,
      };
    } catch (error) {
      // A busy model says nothing about the quality of its scores.
      const isBusy = APICallError.isInstance(error) && error.isRetryable;
      if (!isBusy || attempt === MAX_TRIES) throw error;
      await wait(BUSY_PAUSE_MS);
    }
  }
}

test(`${model.modelId} scores the saved answers like a person`, async () => {
  const results: EvalResult[] = [];
  for (const evalCase of cases) {
    if (results.length > 0) await wait(PAUSE_MS);
    results.push(await run(evalCase));
  }

  const report = formatReport(model.modelId, results);
  console.log(report);
  mkdirSync("evals/results", { recursive: true });
  writeFileSync(`evals/results/${model.modelId}.md`, report);
  // On GitHub, the report is on the page of the run.
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) appendFileSync(summaryFile, report);

  const share = results.filter(isAccepted).length / results.length;
  expect(share).toBeGreaterThanOrEqual(MIN_ACCEPTED_SHARE);
});
