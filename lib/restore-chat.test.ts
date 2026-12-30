import { expect, test } from "vitest";
import { restoreChat } from "@/lib/restore-chat";
import { getMessageScore, getMessageText } from "@/lib/ui-message";

const score = { correctness: 4, clarity: 3, fix: "Add an example." };
const u1 = { id: "u1", role: "user", text: "Answer" } as const;
const u2 = { id: "u2", role: "user", text: "Longer answer" } as const;
const a1 = { id: "a1", role: "assistant", text: "Feedback" } as const;
const u3 = { id: "u3", role: "user", text: "Follow-up" } as const;
const a2 = { id: "a2", role: "assistant", text: "Reply" } as const;

test("the messages keep their order, and the score is on the first reply", () => {
  const chat = restoreChat({ messages: [u1, a1, u3, a2], score }, true);
  expect(chat.messages.map(getMessageText)).toEqual([
    "Answer",
    "Feedback",
    "Follow-up",
    "Reply",
  ]);
  expect(chat.messages.map(getMessageScore)).toEqual([
    undefined,
    score,
    undefined,
    undefined,
  ]);
  expect(chat.unanswered).toBeUndefined();
  expect(chat.unscored).toBeUndefined();
});

test("a last message without a reply goes to the form with its id", () => {
  const chat = restoreChat({ messages: [u1, a1, u3], score }, true);
  expect(chat.messages.map(({ id }) => id)).toEqual(["u1", "a1"]);
  expect(chat.unanswered).toEqual({ id: "u3", text: "Follow-up" });
});

test("without a saved score, Retry sends the message before the first reply", () => {
  const messages = [u1, u2, a1, u3, a2];
  expect(restoreChat({ messages, score: null }, true).unscored).toEqual({
    messageId: "a1",
    answer: "Longer answer",
    canRetry: true,
  });
});

test("without a reply, there is no score to ask for", () => {
  const chat = restoreChat({ messages: [u1, u2], score: null }, true);
  expect(chat.messages.map(({ id }) => id)).toEqual(["u1"]);
  expect(chat.unscored).toBeUndefined();
});

test("if the question left the bank, all messages stay and Retry is gone", () => {
  const chat = restoreChat({ messages: [u1, a1, u3], score: null }, false);
  expect(chat.messages.map(({ id }) => id)).toEqual(["u1", "a1", "u3"]);
  expect(chat.unanswered).toBeUndefined();
  expect(chat.unscored?.canRetry).toBe(false);
});
