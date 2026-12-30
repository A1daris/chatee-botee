import { expect, test } from "vitest";
import { questions } from "@/lib/questions";
import { questionBankSchema, topicSchema } from "@/lib/schemas/question";

const question = {
  id: "js-1",
  topic: "javascript",
  level: "middle",
  text: "What is a closure?",
  keyPoints: ["A function with its scope"],
};

function isValid(...bank: unknown[]) {
  return questionBankSchema.safeParse(bank).success;
}

test("the question bank has questions for every topic", () => {
  const topics = new Set(questions.map(({ topic }) => topic));
  expect([...topics].sort()).toEqual([...topicSchema.options].sort());
});

test("every topic opens with a senior question", () => {
  for (const topic of topicSchema.options) {
    const first = questions.find((q) => q.topic === topic);
    expect(first?.level, topic).toBe("senior");
  }
});

test("a question can have code", () => {
  expect(isValid(question)).toBe(true);
  expect(isValid({ ...question, code: "  let a;" })).toBe(true);
  expect(isValid({ ...question, code: " " })).toBe(false);
});

test.each([
  ["a blank id", { id: " " }],
  ["an unknown topic", { topic: "css" }],
  ["an unknown level", { level: "junior" }],
  ["a blank text", { text: " " }],
  ["no key points", { keyPoints: [] }],
  ["a blank key point", { keyPoints: [" "] }],
  ["an unknown field", { keypoints: [] }],
])("%s is rejected", (_name, change) => {
  expect(isValid({ ...question, ...change })).toBe(false);
});

test("two questions can't have the same id", () => {
  expect(isValid(question, { ...question, id: "js-2" })).toBe(true);
  expect(isValid(question, question)).toBe(false);
});
