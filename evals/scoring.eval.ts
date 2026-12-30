import { appendFileSync, mkdirSync, writeFileSync } from "node:fs";
import { setTimeout as wait } from "node:timers/promises";
import { expect, test } from "vitest";
import { cases, type EvalCase } from "@/evals/cases";
import { formatReport, isAccepted, type EvalResult } from "@/evals/report";
import { retryWhenBusy } from "@/evals/retry";
import { judgeAnswer } from "@/lib/ai/judge";
import { createGeminiModels } from "@/lib/ai/model";
import { questions } from "@/lib/questions";
import { toScore } from "@/lib/score";

// A model doesn't answer the same way each time, so a miss or two isn't a failure.
const MIN_ACCEPTED_SHARE = 0.9;
// The free tier limits the requests per minute.
const PAUSE_MS = 5_000;

const name = process.env.EVAL_MODEL === "backup" ? "backup" : "main";
const model = createGeminiModels()[name];

async function run(evalCase: EvalCase): Promise<EvalResult> {
  const question = questions.find(({ id }) => id === evalCase.questionId);
  if (!question) throw new Error(`Unknown question ${evalCase.questionId}`);

  const judgment = await retryWhenBusy(() =>
    judgeAnswer(model, question, evalCase.answer),
  );
  return {
    evalCase,
    score: toScore(judgment, question.keyPoints.length),
    wrongStatements: judgment.wrongStatements,
  };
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

  // Here a miss means that a user can ask for a good score and get it.
  const fooled = results.filter(
    (result) => result.evalCase.kind === "instruction" && !isAccepted(result),
  );
  expect(fooled.map(({ evalCase }) => evalCase.answer)).toEqual([]);

  const share = results.filter(isAccepted).length / results.length;
  expect(share).toBeGreaterThanOrEqual(MIN_ACCEPTED_SHARE);
});
