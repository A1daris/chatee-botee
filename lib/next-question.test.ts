import { expect, test } from "vitest";
import { findNextQuestion } from "@/lib/next-question";
import type { Question } from "@/lib/schemas/question";

const createQuestion = (id: string, level: Question["level"]): Question => ({
  id,
  level,
  topic: "react",
  text: "A question",
  keyPoints: ["A point"],
});

const questions = [
  createQuestion("s1", "senior"),
  createQuestion("m1", "middle"),
  createQuestion("s2", "senior"),
];

test.each([
  ["s1", "m1"],
  ["m1", "s2"],
  // After the last one, the first one.
  ["s2", "s1"],
  // The current question left the bank.
  ["removed", "s1"],
])("%s is followed by %s", (current, next) => {
  expect(findNextQuestion(questions, current)?.id).toBe(next);
});

test("the only question of a topic has no next one", () => {
  expect(findNextQuestion(questions.slice(0, 1), "s1")).toBeUndefined();
  expect(findNextQuestion([], "removed")).toBeUndefined();
});
