import type { UIMessage } from "ai";
import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useAnswerScore } from "@/components/use-answer-score";
import { apiErrors } from "@/lib/api-error";

const score = { correctness: 4, clarity: 3, fix: "Add an example." };
const fetchMock = vi.fn<typeof fetch>();

function message(id: string, role: "user" | "assistant", text: string) {
  return { id, role, parts: [{ type: "text", text }] } satisfies UIMessage;
}

const answer = message("1", "user", "My answer");
const feedback = message("2", "assistant", "Good answer");

function renderScore() {
  const { result } = renderHook(() => useAnswerScore("js-1"));
  const finishReply = (reply: UIMessage, messages: UIMessage[]) =>
    act(async () => result.current.scoreFirstAnswer(reply, messages));
  return { result, finishReply };
}

function sentAnswers() {
  return fetchMock.mock.calls.map(
    ([, init]) => JSON.parse(String(init?.body)) as unknown,
  );
}

beforeEach(() => {
  fetchMock
    .mockReset()
    .mockImplementation(async () => Response.json({ score }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("the first answer gets a score, and a follow-up doesn't", async () => {
  const { result, finishReply } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() =>
    expect(result.current.scoring).toEqual({
      messageId: "2",
      answer: "My answer",
      state: { status: "done", score },
    }),
  );

  const followUp = message("3", "user", "Explain the second point");
  const reply = message("4", "assistant", "Sure");
  await finishReply(reply, [answer, feedback, followUp, reply]);
  expect(sentAnswers()).toEqual([{ questionId: "js-1", answer: "My answer" }]);
});

test("a reply that was stopped before any text gets no score", async () => {
  const { result, finishReply } = renderScore();
  const empty = message("2", "assistant", "");
  await finishReply(empty, [answer, empty]);
  expect(result.current.scoring).toBeUndefined();
  expect(fetchMock).not.toHaveBeenCalled();
});

test("Retry sends the same answer again after an error", async () => {
  fetchMock.mockImplementationOnce(async () => {
    const { status, message } = apiErrors.AI_UNAVAILABLE;
    return Response.json(
      { error: { code: "AI_UNAVAILABLE", message } },
      { status },
    );
  });
  const { result, finishReply } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() =>
    expect(result.current.scoring?.state).toEqual({
      status: "error",
      message: apiErrors.AI_UNAVAILABLE.message,
      canRetry: true,
    }),
  );

  await act(async () => result.current.retryScore());
  expect(result.current.scoring?.state).toEqual({ status: "done", score });
  const [first, second] = sentAnswers();
  expect(second).toEqual(first);
});

test("without a connection, the message says so", async () => {
  fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const { result, finishReply } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() =>
    expect(result.current.scoring?.state).toMatchObject({
      status: "error",
      message: expect.stringContaining("No connection"),
    }),
  );
});

test("a new attempt keeps the last score and scores the next answer", async () => {
  const { result, finishReply } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() =>
    expect(result.current.scoring?.state.status).toBe("done"),
  );

  act(() => result.current.startNewAttempt());
  expect(result.current.scoring).toBeUndefined();
  expect(result.current.previousScore).toEqual(score);

  const secondAnswer = message("5", "user", "My second answer");
  const secondFeedback = message("6", "assistant", "Better");
  await finishReply(secondFeedback, [secondAnswer, secondFeedback]);
  expect(sentAnswers()).toHaveLength(2);
});
