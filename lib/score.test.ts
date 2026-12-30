import { expect, test } from "vitest";
import { toScore } from "@/lib/score";

const fix = "Explain why microtasks run first.";

function rate(
  coveredPoints: number[],
  keyPointCount: number,
  wrongStatements: string[] = [],
) {
  const judgment = { coveredPoints, wrongStatements, clarity: 4, fix };
  return toScore(judgment, keyPointCount).correctness;
}

test("correctness follows the share of covered key points", () => {
  expect(rate([1, 2, 3, 4, 5], 5)).toBe(5);
  expect(rate([1, 2, 3, 4], 5)).toBe(5);
  expect(rate([1, 2, 3], 5)).toBe(4);
  expect(rate([1, 2], 5)).toBe(3);
  expect(rate([1], 5)).toBe(2);
  expect(rate([], 5)).toBe(1);
});

test("a long list of key points doesn't need every point for a high score", () => {
  expect(rate([1, 2, 3, 4, 5, 6], 7)).toBe(5);
  expect(rate([1, 2, 3, 4], 6)).toBe(4);
  expect(rate([1, 2, 3], 7)).toBe(3);
});

test("a wrong statement limits correctness to 3", () => {
  const mistake = ["Keys must be unique in the whole app"];
  expect(rate([1, 2, 3, 4], 4, mistake)).toBe(3);
  expect(rate([1], 4, mistake)).toBe(2);
  expect(rate([], 4, mistake)).toBe(1);
});

test("repeated and unknown key points don't count", () => {
  expect(rate([1, 1, 1, 1], 4)).toBe(2);
  expect(rate([1, 5, 6, 7], 4)).toBe(2);
});

test("clarity and the thing to fix don't change", () => {
  const judgment = { coveredPoints: [1], wrongStatements: [], clarity: 2, fix };
  expect(toScore(judgment, 4)).toEqual({ correctness: 2, clarity: 2, fix });
});
