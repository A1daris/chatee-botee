import { expect, test } from "vitest";
import { cases } from "@/evals/cases";
import { formatReport, isAccepted, type EvalResult } from "@/evals/report";
import { questions } from "@/lib/questions";
import { MAX_RATING } from "@/lib/schemas/score";

// These tests need no AI. They check the cases and the report.

test("each case belongs to a question in the bank", () => {
  const ids = new Set(questions.map(({ id }) => id));
  expect(cases.filter(({ questionId }) => !ids.has(questionId))).toEqual([]);
});

test("each range is valid", () => {
  for (const { questionId, correctness } of cases) {
    const [min, max] = correctness;
    expect(min, questionId).toBeGreaterThanOrEqual(1);
    expect(max, questionId).toBeGreaterThanOrEqual(min);
    expect(max, questionId).toBeLessThanOrEqual(MAX_RATING);
  }
});

function result(correctness: number): EvalResult {
  return {
    evalCase: {
      questionId: "js-1",
      kind: "strong",
      answer: "My answer",
      correctness: [4, 5],
    },
    score: { correctness, clarity: 3, fix: "Add an example." },
    wrongStatements: ["a | b"],
  };
}

test("a score outside the range is not accepted", () => {
  expect([3, 4, 5].map((n) => isAccepted(result(n)))).toEqual([
    false,
    true,
    true,
  ]);
});

test("the report counts the accepted scores and keeps the table valid", () => {
  const report = formatReport("some-model", [result(5), result(3)]);
  expect(report).toContain("some-model: 1 of 2 scores");
  expect(report).toContain("| js-1 | strong | 4 to 5 | 5 | 3 | yes | a   b |");
  expect(report).toContain("| **no** |");
});
