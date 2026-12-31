import { expect, test } from "vitest";
import { findNextQuestion } from "@/lib/next-question";

const questions = [
  { id: "s1", level: "senior" },
  { id: "m1", level: "middle" },
  { id: "s2", level: "senior" },
] as const;

test.each([
  ["all", "s1", "m1"],
  ["all", "s2", "s1"],
  ["senior", "s1", "s2"],
  ["senior", "s2", "s1"],
  // The current question can have another level.
  ["senior", "m1", "s2"],
  ["middle", "s2", "m1"],
  // The current question left the bank.
  ["all", "removed", "s1"],
  ["middle", "removed", "m1"],
] as const)("with %s, %s is followed by %s", (level, current, next) => {
  expect(findNextQuestion([...questions], current, level)?.id).toBe(next);
});

test("the only question of a level has no next one", () => {
  expect(findNextQuestion([...questions], "m1", "middle")).toBeUndefined();
  expect(findNextQuestion([questions[0]], "s1", "all")).toBeUndefined();
  expect(findNextQuestion([questions[0]], "s1", "middle")).toBeUndefined();
});
