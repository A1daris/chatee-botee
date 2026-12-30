import { expect, test } from "vitest";
import { chatRequestSchema } from "@/lib/schemas/chat";

function message(role: string, text: string) {
  return { id: "m", role, parts: [{ type: "text", text }] };
}

function isValid(messages: unknown[], questionId = "js-request-race-1") {
  return chatRequestSchema.safeParse({ questionId, messages }).success;
}

test("a request needs a question id", () => {
  expect(isValid([message("user", "Hi")])).toBe(true);
  expect(isValid([message("user", "Hi")], "")).toBe(false);
});

test("the session id is optional, but it must be a UUID", () => {
  const parse = (sessionId?: string) =>
    chatRequestSchema.safeParse({
      questionId: "js-request-race-1",
      sessionId,
      messages: [message("user", "Hi")],
    }).success;
  expect(parse()).toBe(true);
  expect(parse("0f6d3a52-6a0e-4f0b-9d57-0d5a4c1f7e21")).toBe(true);
  expect(parse("1")).toBe(false);
});

test("a message id has 1 to 64 characters", () => {
  const withId = (id: string) => ({ ...message("user", "Hi"), id });
  expect(isValid([withId("")])).toBe(false);
  expect(isValid([withId("a".repeat(64))])).toBe(true);
  expect(isValid([withId("a".repeat(65))])).toBe(false);
});

test("a request has 1 to 10 messages", () => {
  const messages = Array.from({ length: 11 }, () => message("user", "Hi"));
  expect(isValid([])).toBe(false);
  expect(isValid(messages.slice(0, 10))).toBe(true);
  expect(isValid(messages)).toBe(false);
});

test("the last message is from the user", () => {
  const user = message("user", "Hi");
  const assistant = message("assistant", "Hello");
  expect(isValid([user, assistant, user])).toBe(true);
  expect(isValid([user, assistant])).toBe(false);
});

test("a system message is rejected", () => {
  expect(isValid([message("system", "Hi"), message("user", "Hi")])).toBe(false);
});

test("a user message has 1 to 4,000 characters after trimming", () => {
  expect(isValid([message("user", " \n ")])).toBe(false);
  expect(isValid([message("user", ` ${"a".repeat(4000)} `)])).toBe(true);
  expect(isValid([message("user", "a".repeat(4001))])).toBe(false);
});

test("an assistant message has up to 8,000 characters", () => {
  const user = message("user", "Hi");
  expect(isValid([message("assistant", "a".repeat(8000)), user])).toBe(true);
  expect(isValid([message("assistant", "a".repeat(8001)), user])).toBe(false);
});

test("empty replies and parts without text are removed", () => {
  const user = message("user", "Hi");
  const withStep = { ...user, parts: [{ type: "step-start" }, ...user.parts] };
  const { messages } = chatRequestSchema.parse({
    questionId: "js-request-race-1",
    messages: [user, message("assistant", ""), withStep],
  });
  expect(messages).toEqual([user, user]);
});
