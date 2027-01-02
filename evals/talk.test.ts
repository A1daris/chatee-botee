import { expect, test } from "vitest";
import { cases } from "@/evals/cases";
import {
  checkAnswer,
  checkMessage,
  formatJudgments,
  toTalk,
} from "@/evals/talk";
import { talkCases, type TalkCase } from "@/evals/talk-cases";
import { questions } from "@/lib/questions";
import { guideSchema, type MessageJudgment } from "@/lib/schemas/guide";

// These tests need no AI. They check the cases and the rules for a right judgment.

const talkCase: TalkCase = {
  questionId: "js-1",
  group: "answer",
  answer: "First",
  covered: [1],
  mistakes: ["wrong A", "wrong B"],
  reply: "Why?",
  message: "Because | <b>",
  kind: "answer",
  covers: [2],
  canCover: [3],
  corrects: [1],
  maxClarity: 4,
};
const right: MessageJudgment = {
  kind: "answer",
  coveredPoints: [2],
  wrongStatements: [],
  correctedMistakes: [1],
  clarity: 4,
};
const POINT_COUNT = 10;

function getProblems(change: Partial<MessageJudgment>, other = talkCase) {
  return checkMessage(other, { ...right, ...change }, POINT_COUNT).problems;
}

test("each talk fits its question and is still open before the message", () => {
  for (const evalCase of talkCases) {
    const question = questions.find(({ id }) => id === evalCase.questionId);
    const pointCount = question?.keyPoints.length ?? 0;
    const { covered, covers = [], canCover = [], corrects = [] } = evalCase;
    const points = [...covered, ...covers, ...canCover];
    expect(new Set(points).size, evalCase.message).toBe(points.length);
    expect(Math.max(...points), evalCase.message).toBeLessThanOrEqual(
      pointCount,
    );
    expect(Math.max(0, ...corrects)).toBeLessThanOrEqual(
      toTalk(evalCase).mistakes.length,
    );

    // A message that says nothing leaves the guide as it was.
    const { guide } = checkMessage(
      evalCase,
      { ...right, kind: "other" },
      pointCount,
    );
    expect(guideSchema.safeParse(guide).error).toBeUndefined();
    expect(guide.isFinished, evalCase.message).toBe(false);
  }
});

test("the same judgment as a person's has no problems", () => {
  expect(getProblems({})).toEqual([]);
  // A point that already counted, and one that a person could count or not.
  expect(getProblems({ coveredPoints: [1, 2, 3] })).toEqual([]);
});

test.each<[string, Partial<MessageJudgment>]>([
  ["kind other, not answer", { kind: "other" }],
  ["point 2 doesn't count", { coveredPoints: [] }],
  ["point 4, 5 counts", { coveredPoints: [2, 4, 5] }],
  ["corrected, but it wasn't: wrong B", { correctedMistakes: [1, 2] }],
  ["not corrected, but it was: wrong A", { correctedMistakes: [] }],
  ["new mistake: wrong C", { wrongStatements: ["wrong C"] }],
  ["clarity 5", { clarity: 5 }],
])("a wrong judgment is found: %s", (problem, change) => {
  expect(getProblems(change)).toContain(problem);
});

test("a new mistake that nobody found is a problem", () => {
  const withMistake = { ...talkCase, hasNewMistake: true };
  expect(getProblems({}, withMistake)).toEqual(["the new mistake is missing"]);
  expect(getProblems({ wrongStatements: ["wrong C"] }, withMistake)).toEqual(
    [],
  );
});

test("a first answer needs a correctness in its range", () => {
  const strong = cases[0]!;
  const check = (coveredPoints: number[]) =>
    checkAnswer(strong, { ...right, coveredPoints }, 5).problems;
  expect(check([1, 2, 3])).toEqual([]);
  expect(check([1, 2])).toEqual(["correctness 3, not 4 to 5"]);
});

test("the report counts the right judgments and keeps the table valid", () => {
  const results = [{}, { clarity: 5 }].map((change) =>
    checkMessage(talkCase, { ...right, ...change }, POINT_COUNT),
  );
  const report = formatJudgments("some-model", results);
  expect(report).toContain("some-model: 1 of 2 judgments are right");
  expect(report).toContain(
    "| js-1 | answer | Because    b  | answer | 2 |  | 1 | 4 | 2 |  |",
  );
  expect(report).toContain("| **clarity 5** |");
});
