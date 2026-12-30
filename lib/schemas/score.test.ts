import { expect, test } from "vitest";
import { scoreRequestSchema, scoreSchema } from "@/lib/schemas/score";

const fix = "Explain why microtasks run first.";

test("ratings are whole numbers from 1 to 5", () => {
  for (const rating of [1, 2, 3, 4, 5]) {
    const score = { correctness: rating, clarity: rating, fix };
    expect(scoreSchema.parse(score)).toEqual(score);
  }

  for (const rating of [0, 6, 2.5]) {
    const badCorrectness = { correctness: rating, clarity: 3, fix };
    const badClarity = { correctness: 3, clarity: rating, fix };
    expect(scoreSchema.safeParse(badCorrectness).success).toBe(false);
    expect(scoreSchema.safeParse(badClarity).success).toBe(false);
  }
});

test("the thing to fix has 1 to 300 characters", () => {
  const isValid = (text: string) =>
    scoreSchema.safeParse({ correctness: 3, clarity: 3, fix: text }).success;
  expect(isValid(" ")).toBe(false);
  expect(isValid("a".repeat(300))).toBe(true);
  expect(isValid("a".repeat(301))).toBe(false);
});

test("an answer has 1 to 4,000 characters after trimming", () => {
  const isValid = (answer: string) =>
    scoreRequestSchema.safeParse({ questionId: "js-request-race-1", answer })
      .success;
  expect(isValid(" ")).toBe(false);
  expect(isValid(` ${"a".repeat(4000)} `)).toBe(true);
  expect(isValid("a".repeat(4001))).toBe(false);
});
