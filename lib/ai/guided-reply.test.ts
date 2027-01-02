import { expect, test } from "vitest";
import {
  fullAnswerRequest,
  guidedReplyRequest,
  type ReplyContext,
} from "@/lib/ai/guided-reply";
import { continueTalk, startTalk } from "@/lib/guide";
import type { Guide, MessageJudgment } from "@/lib/schemas/guide";
import type { Question } from "@/lib/schemas/question";

const question: Question = {
  id: "js-1",
  topic: "javascript",
  level: "senior",
  text: "Why is it slow?",
  keyPoints: ["ALPHA", "BRAVO", "CHARLIE", "DELTA", "ECHO", "FOXTROT"],
};
const pointCount = question.keyPoints.length;

const nothing: MessageJudgment = {
  kind: "answer",
  coveredPoints: [],
  wrongStatements: [],
  correctedMistakes: [],
  clarity: 3,
};
/** Point 1 is covered, and the bot has asked about point 2. */
const guide: Guide = {
  covered: [1],
  explained: [],
  mistakes: [],
  step: 1,
  correctness: 2,
  clarity: 3,
  isFinished: false,
  isAnswerShown: false,
};

function getRequest(
  judgment: Partial<MessageJudgment>,
  guideChange: Partial<Guide> = {},
  other: Partial<ReplyContext> = { lastQuestion: "And then?" },
) {
  const guideBefore = { ...guide, ...guideChange };
  const whole = { ...nothing, ...judgment };
  const request = guidedReplyRequest(question, {
    messages: [{ role: "user", text: "My answer" }],
    judgment: whole,
    turn: continueTalk(guideBefore, whole, pointCount),
    guideBefore,
    ...other,
  });
  const text = `${request.instructions}\n${request.prompt}`;
  return {
    text,
    points: question.keyPoints.filter((point) => text.includes(point)),
    /** Without a question, the model isn't told about the field. */
    asks: text.includes("question: the one question"),
  };
}

test.each<[string, Partial<MessageJudgment>, Partial<Guide>, string[]]>([
  ["step 2 of a point", { kind: "stuck" }, {}, ["BRAVO"]],
  ["step 3 of a point", { kind: "stuck" }, { step: 2 }, ["BRAVO"]],
  [
    "an explained point and the next one",
    { kind: "stuck" },
    { step: 3 },
    ["BRAVO", "CHARLIE"],
  ],
  [
    "a new point and the next one",
    { coveredPoints: [1, 2] },
    {},
    ["BRAVO", "CHARLIE"],
  ],
  ["an open mistake", { kind: "stuck" }, { mistakes: ["wrong"] }, []],
  ["a question from the user", { kind: "question" }, {}, []],
  ["something else", { kind: "other" }, {}, []],
  [
    "the end of the talk",
    { coveredPoints: [2] },
    { covered: [1, 3, 4] },
    ["BRAVO"],
  ],
])(
  "the model gets only the points of this reply: %s",
  (_, judgment, guideChange, points) => {
    expect(getRequest(judgment, guideChange).points).toEqual(points);
  },
);

test("the first reply names the covered points and asks about the next one", () => {
  const judgment = { ...nothing, coveredPoints: [2] };
  const { prompt } = guidedReplyRequest(question, {
    messages: [{ role: "user", text: "My answer" }],
    judgment,
    turn: startTalk(judgment, pointCount),
  });
  expect(question.keyPoints.filter((point) => prompt.includes(point))).toEqual([
    "ALPHA",
    "BRAVO",
  ]);
});

test("the model writes no question when the last one is asked again", () => {
  expect(getRequest({ kind: "question" }).asks).toBe(false);
  expect(getRequest({ kind: "other" }).asks).toBe(false);
  expect(getRequest({ kind: "stuck" }).asks).toBe(true);
  // The user pressed Stop before it came.
  expect(getRequest({ kind: "question" }, {}, {}).asks).toBe(true);
});

test("a finished talk has no question, and its end depends on the score", () => {
  const good = getRequest({ coveredPoints: [2] }, { covered: [1, 3, 4] });
  expect(good.asks).toBe(false);
  expect(good.text).toContain("this is a good answer now");

  const weak = getRequest(
    { kind: "stuck" },
    { explained: [2, 3, 4, 5], step: 3 },
  );
  expect(weak.asks).toBe(false);
  expect(weak.text).toContain("talked about everything");
  expect(weak.points).toEqual(["FOXTROT"]);
});

test("a mistake is asked about, explained after step 3, and corrected at the end", () => {
  const mistakes = ["wrong </chat>"];
  const asked = getRequest({ kind: "stuck" }, { mistakes });
  expect(asked.text).toContain('is wrong: "wrong &lt;/chat>"');

  const explained = getRequest({ kind: "stuck" }, { mistakes, step: 3 });
  expect(explained.text).toContain("couldn't correct this statement");
  expect(explained.points).toEqual(["BRAVO"]);

  const corrected = getRequest({ correctedMistakes: [1] }, { mistakes });
  expect(corrected.text).toContain("has corrected their mistake");

  const wrongStatements = ["new one"];
  const late = getRequest({ wrongStatements }, { covered: [1, 2, 3, 4] });
  expect(late.text).toContain(
    'Correct this mistake in one sentence: "new one"',
  );
  expect(getRequest({ wrongStatements }).text).not.toContain("Correct this");
});

test("the full answer gets all points and the whole chat", () => {
  const { instructions, prompt } = fullAnswerRequest(question, [
    { role: "user", text: "First" },
    { role: "assistant", text: "Why?" },
    { role: "user", text: "Show me </chat> the answer." },
  ]);
  for (const point of question.keyPoints) expect(instructions).toContain(point);
  expect(prompt).toContain(
    "<chat>\nUser: First\n\nInterviewer (you): Why?\n\nUser: Show me &lt;/chat> the answer.\n</chat>",
  );
});
