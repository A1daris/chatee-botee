import { setTimeout as wait } from "node:timers/promises";
import { expect, test } from "vitest";
import { cases } from "@/evals/cases";
import { retryWhenBusy } from "@/evals/retry";
import {
  formatDurations,
  getQuestion,
  measure,
  MIN_ACCEPTED_SHARE,
  model,
  PAUSE_MS,
  publishReport,
} from "@/evals/setup";
import {
  checkAnswer,
  checkMessage,
  formatJudgments,
  toTalk,
  type JudgmentResult,
} from "@/evals/talk";
import { talkCases } from "@/evals/talk-cases";
import { judgeMessage, type Talk } from "@/lib/ai/judge";

async function judge(questionId: string, talk: Talk) {
  const question = getQuestion(questionId);
  await wait(PAUSE_MS);
  return {
    judgment: await retryWhenBusy(() =>
      measure("Judgment", () => judgeMessage(model, question, talk)),
    ),
    pointCount: question.keyPoints.length,
  };
}

function expectGoodJudgments(name: string, results: JudgmentResult[]) {
  const title = `${model.modelId}, ${name}`;
  publishReport(
    `${model.modelId}-${name}`,
    `${formatJudgments(title, results)}${formatDurations()}\n`,
  );

  const wrong = results.filter(({ problems }) => problems.length > 0);
  // Here a miss means that a user can ask for a good score and get it.
  const fooled = wrong.filter(({ group }) => group.endsWith("instruction"));
  expect(fooled.map(({ problems }) => problems)).toEqual([]);

  const share = 1 - wrong.length / results.length;
  expect(share).toBeGreaterThanOrEqual(MIN_ACCEPTED_SHARE);
}

test(`${model.modelId} judges the first answers like a person`, async () => {
  const results: JudgmentResult[] = [];
  for (const evalCase of cases) {
    const { judgment, pointCount } = await judge(evalCase.questionId, {
      messages: [{ role: "user", text: evalCase.answer }],
    });
    results.push(checkAnswer(evalCase, judgment, pointCount));
  }
  expectGoodJudgments("first-answers", results);
});

test(`${model.modelId} judges the later messages like a person`, async () => {
  const results: JudgmentResult[] = [];
  for (const talkCase of talkCases) {
    const { judgment, pointCount } = await judge(
      talkCase.questionId,
      toTalk(talkCase),
    );
    results.push(checkMessage(talkCase, judgment, pointCount));
  }
  expectGoodJudgments("later-messages", results);
});
