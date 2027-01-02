import { expect, test } from "vitest";
import { continueTalk, finishTalk, startTalk } from "@/lib/guide";
import type { Guide, MessageJudgment } from "@/lib/schemas/guide";

const POINTS = 5;

/** An answer that covers nothing and has no mistake, unless `changes` say so. */
function judge(changes: Partial<MessageJudgment> = {}): MessageJudgment {
  return {
    kind: "answer",
    coveredPoints: [],
    wrongStatements: [],
    correctedMistakes: [],
    clarity: 3,
    ...changes,
  };
}

const cover = (...coveredPoints: number[]) => judge({ coveredPoints });
const stuck = judge({ kind: "stuck" });

/** Plays a talk and returns its last turn. */
function play(first: MessageJudgment, ...later: MessageJudgment[]) {
  return later.reduce(
    ({ guide }, judgment) => continueTalk(guide, judgment, POINTS),
    startTalk(first, POINTS),
  );
}

const point = (number: number) => ({ type: "point", number });
const mistake = (quote: string) => ({ type: "mistake", quote });

test("the example talk from the spec", () => {
  const talk = [
    cover(2),
    judge(),
    judge({ kind: "question" }),
    cover(1),
    cover(3),
  ];
  const turns = talk.map((_judgment, index) => {
    const [first = judge(), ...later] = talk.slice(0, index + 1);
    const { guide, ask } = play(first, ...later);
    return [guide.covered, guide.correctness, ask, guide.step];
  });
  expect(turns).toEqual([
    [[2], 2, point(1), 1],
    [[2], 2, point(1), 2],
    [[2], 2, point(1), 2],
    [[2, 1], 3, point(3), 1],
    [[2, 1, 3], 4, undefined, 1],
  ]);
});

test("the talk is finished at correctness 4, and a 5 is still possible", () => {
  const good = play(cover(1, 2, 3));
  expect(good.guide).toMatchObject({ correctness: 4, isFinished: true });
  expect(play(cover(1, 2, 3), cover(4)).guide.correctness).toBe(5);
  expect(play(cover(1, 2)).guide).toMatchObject({
    correctness: 3,
    isFinished: false,
  });
});

test("the bot explains a point after three questions that didn't help", () => {
  expect(play(cover(2), stuck).guide.step).toBe(2);
  expect(play(cover(2), stuck, judge()).guide.step).toBe(3);

  const turn = play(cover(2), stuck, judge(), stuck);
  expect(turn.explain).toEqual(point(1));
  expect(turn.ask).toEqual(point(3));
  expect(turn.guide).toMatchObject({ explained: [1], step: 1, correctness: 2 });
  // Only in this turn.
  expect(play(cover(2), stuck, judge(), stuck, stuck).explain).toBeUndefined();
});

test("a point that the bot explained doesn't count later", () => {
  const { guide } = play(cover(2), stuck, stuck, stuck, cover(1));
  expect(guide).toMatchObject({ covered: [2], correctness: 2 });
  // So it is no progress with the next point.
  expect(guide.step).toBe(2);
});

test("progress on another point keeps the step", () => {
  const { guide, ask } = play(cover(2), stuck, cover(4));
  expect(ask).toEqual(point(1));
  expect(guide).toMatchObject({ step: 2, covered: [2, 4], correctness: 3 });
});

test.each(["question", "other"] as const)(
  "a message of the kind %s changes nothing",
  (kind) => {
    const before = play(cover(2), stuck);
    const message = judge({
      kind,
      coveredPoints: [1, 3, 4],
      wrongStatements: ["Types exist at runtime"],
      clarity: 1,
    });
    expect(continueTalk(before.guide, message, POINTS)).toEqual(before);
  },
);

test('"I don\'t know" never adds points or changes the clarity', () => {
  const message = judge({ kind: "stuck", coveredPoints: [1], clarity: 1 });
  expect(play(cover(2), message).guide).toMatchObject({
    covered: [2],
    clarity: 3,
  });
});

test("clarity is the rating of the last answer", () => {
  expect(play(judge({ clarity: 5 }), judge({ clarity: 2 })).guide.clarity).toBe(
    2,
  );
});

test("the first message is always an answer", () => {
  const first = judge({ kind: "question", coveredPoints: [1] });
  expect(play(first).guide).toMatchObject({ covered: [1], correctness: 2 });
});

test("a mistake comes first and keeps correctness at 3", () => {
  const first = judge({
    coveredPoints: [1, 2, 3],
    wrongStatements: ["Types exist at runtime"],
  });
  const { guide, ask } = play(first);
  expect(ask).toEqual(mistake("Types exist at runtime"));
  expect(guide).toMatchObject({ correctness: 3, isFinished: false });

  const corrected = play(first, judge({ correctedMistakes: [1] }));
  expect(corrected.guide).toMatchObject({
    mistakes: [],
    correctness: 4,
    isFinished: true,
  });
});

test("a new mistake before a 4 interrupts the open point", () => {
  const wrong = judge({ wrongStatements: ["any is safe"] });
  const turn = play(cover(2), stuck, wrong);
  expect(turn.ask).toEqual(mistake("any is safe"));
  expect(turn.guide.step).toBe(1);

  const back = play(cover(2), stuck, wrong, judge({ correctedMistakes: [1] }));
  expect(back.ask).toEqual(point(1));
  expect(back.guide.step).toBe(1);
});

test("with a new mistake after step 3, the bot explains the point first", () => {
  const wrong = judge({ wrongStatements: ["any is safe"] });
  const turn = play(cover(2), stuck, stuck, wrong);
  expect(turn.explain).toEqual(point(1));
  expect(turn.ask).toEqual(mistake("any is safe"));
  expect(turn.guide.step).toBe(1);
});

test("a new mistake after a 4 doesn't lower the score", () => {
  const wrong = judge({ wrongStatements: ["any is safe"] });
  expect(play(cover(1, 2, 3), wrong).guide).toMatchObject({
    mistakes: [],
    correctness: 4,
    isFinished: true,
  });
});

test("a mistake that the bot explained no longer limits the score", () => {
  const first = judge({
    coveredPoints: [1, 2, 3],
    wrongStatements: ["any is safe"],
  });
  const turn = play(first, stuck, stuck, stuck);
  expect(turn.explain).toEqual(mistake("any is safe"));
  expect(turn.guide).toMatchObject({ mistakes: [], correctness: 4 });
});

test("two mistakes are corrected one after the other", () => {
  const first = judge({ wrongStatements: ["first", "second"] });
  const turn = play(first, stuck, judge({ correctedMistakes: [1] }));
  expect(turn.ask).toEqual(mistake("second"));
  expect(turn.guide.step).toBe(1);
  // The other one first: the question about the oldest mistake stays.
  const other = play(first, stuck, judge({ correctedMistakes: [2] }));
  expect(other.ask).toEqual(mistake("first"));
  expect(other.guide.step).toBe(2);
});

test("mistakes are short, few and not repeated", () => {
  const long = "a".repeat(201);
  const first = judge({
    wrongStatements: [" b ", "b", " ", long, "c", "d"],
  });
  expect(play(first).guide.mistakes).toEqual(["b", "a".repeat(200), "c"]);
});

test("the talk can end below 4 when nothing is left to ask about", () => {
  // Three points explained, so only two can count.
  const explainOne = [stuck, stuck, stuck];
  const turn = play(cover(4, 5), ...explainOne, ...explainOne, ...explainOne);
  expect(turn.explain).toEqual(point(3));
  expect(turn.ask).toBeUndefined();
  expect(turn.guide).toMatchObject({
    explained: [1, 2, 3],
    correctness: 3,
    isFinished: true,
  });
  // Another message changes nothing.
  expect(continueTalk(turn.guide, stuck, POINTS).guide).toEqual(turn.guide);
});

test("repeated and unknown key points don't count", () => {
  expect(play(cover(2, 2, 6), cover(2, 20)).guide.covered).toEqual([2]);
});

test("the answer finishes the talk and keeps the score", () => {
  const { guide } = play(cover(2), stuck);
  expect(finishTalk(guide, POINTS)).toEqual({
    ...guide,
    isFinished: true,
    isAnswerShown: true,
  });
});

test("correctness is never taken from the guide", () => {
  const { guide } = play(cover(2));
  const forged: Guide = { ...guide, correctness: 5, isFinished: true };
  const question = judge({ kind: "question" });
  expect(continueTalk(forged, question, POINTS).guide).toEqual(guide);
  expect(finishTalk(forged, POINTS).correctness).toBe(2);
});
