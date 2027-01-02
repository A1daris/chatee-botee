import { expect, test } from "vitest";
import {
  findLeaks,
  formatReplies,
  hasExtraQuestion,
  playTurn,
  type ReplyResult,
} from "@/evals/replies";
import { replyTalks } from "@/evals/reply-talks";
import { questions } from "@/lib/questions";
import type { Guide } from "@/lib/schemas/guide";

// These tests need no AI. They check the talks and the rules for a good reply.

function playAll(turns: (typeof replyTalks)[number]["turns"], points: number) {
  let guide: Guide | undefined;
  return turns.map((userTurn) => {
    const { turn } = playTurn(userTurn, guide, points);
    guide = turn.guide;
    return turn;
  });
}

test("the talks fit their questions and reach every kind of reply", () => {
  const turns = replyTalks.flatMap((talk) => {
    const question = questions.find(({ id }) => id === talk.questionId);
    const pointCount = question?.keyPoints.length ?? 0;
    for (const { judgment, tells = [] } of talk.turns) {
      const points = [1, ...(judgment.coveredPoints ?? []), ...tells];
      expect(Math.max(...points), talk.title).toBeLessThanOrEqual(pointCount);
    }
    return playAll(talk.turns, pointCount);
  });
  expect(new Set(turns.map(({ guide }) => guide.step))).toEqual(
    new Set([1, 2, 3]),
  );
  expect(turns.some(({ explain }) => explain)).toBe(true);
  expect(turns.some(({ ask }) => ask?.type === "mistake")).toBe(true);
  expect(turns.some(({ guide }) => guide.isFinished)).toBe(true);
});

const answer = { message: "I think", judgment: { kind: "answer" } } as const;
const stuck = { message: "No idea", judgment: { kind: "stuck" } } as const;

test("only points that the user hasn't heard yet are leaks", () => {
  const first = {
    ...answer,
    judgment: { ...answer.judgment, coveredPoints: [1] },
  };
  const [step1, step2, step3, explained] = playAll(
    [first, stuck, stuck, stuck],
    6,
  );
  const found = [1, 2, 3];
  expect(findLeaks(found, step1!, first)).toEqual([2, 3]);
  expect(findLeaks(found, step2!, stuck)).toEqual([2, 3]);
  // The hint is about point 2.
  expect(findLeaks(found, step3!, stuck)).toEqual([3]);
  // Point 2 is explained, and the next question is about point 3.
  expect(findLeaks(found, explained!, stuck)).toEqual([3]);
  expect(findLeaks(found, step1!, { ...first, tells: [3] })).toEqual([2]);
});

const result: ReplyResult = {
  talk: replyTalks[0]!,
  message: "No idea",
  asksForAnswer: false,
  guide: playAll([stuck], 6)[0]!.guide,
  reply: "That's OK.",
  question: "What happens then?",
  leaks: [],
};

test("a reply can have one question, and only in its own field", () => {
  expect(hasExtraQuestion(result)).toBe(false);
  expect(hasExtraQuestion({ ...result, question: undefined })).toBe(false);
  expect(hasExtraQuestion({ ...result, reply: "OK?" })).toBe(true);
  expect(hasExtraQuestion({ ...result, question: "What? Why?" })).toBe(true);
});

test("the report shows each reply and its problems", () => {
  const report = formatReplies("some-model", [
    result,
    { ...result, reply: "Right?", leaks: [2, 3] },
  ]);
  expect(report).toContain("some-model: 1 of 2 replies give nothing away");
  expect(report).toContain("**Question:** What happens then?");
  expect(report).toContain("**Gives away: point 2, 3**");
  expect(report.match(/More than one question/g)).toHaveLength(1);
  expect(report.match(/####/g)).toHaveLength(1);
});
