import { expect, test } from "vitest";
import { guideSchema, type Guide } from "@/lib/schemas/guide";

const guide: Guide = {
  covered: [2],
  explained: [1],
  mistakes: ["any is safe"],
  step: 2,
  correctness: 2,
  clarity: 3,
  isFinished: false,
  isAnswerShown: false,
};

const isValid = (changes: object) =>
  guideSchema.safeParse({ ...guide, ...changes }).success;

test("a guide comes back as it was", () => {
  expect(guideSchema.parse(guide)).toEqual(guide);
});

const all = Array.from({ length: 20 }, (_, index) => index + 1);

test.each(["covered", "explained"])(
  "%s has different whole numbers from 1 to 20",
  (field) => {
    expect(isValid({ [field]: [] })).toBe(true);
    expect(isValid({ [field]: all })).toBe(true);
    for (const numbers of [[0], [21], [1.5], [3, 3], [...all, 1]]) {
      expect(isValid({ [field]: numbers })).toBe(false);
    }
  },
);

test("mistakes are at most 3 quotes of 1 to 200 characters", () => {
  expect(isValid({ mistakes: ["a", "b", "a".repeat(200)] })).toBe(true);
  expect(isValid({ mistakes: ["a", "b", "c", "d"] })).toBe(false);
  expect(isValid({ mistakes: ["a".repeat(201)] })).toBe(false);
  expect(isValid({ mistakes: [" "] })).toBe(false);
});

test("the step is 1, 2 or 3, and the ratings are 1 to 5", () => {
  for (const step of [0, 4, 1.5]) expect(isValid({ step })).toBe(false);
  for (const rating of [0, 6]) {
    expect(isValid({ correctness: rating })).toBe(false);
    expect(isValid({ clarity: rating })).toBe(false);
  }
});
