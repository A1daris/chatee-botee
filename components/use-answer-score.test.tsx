import { act, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { useAnswerScore } from "@/components/use-answer-score";
import { apiErrors } from "@/lib/api-error";
import type { ChatMessage } from "@/lib/ui-message";

const score = { correctness: 4, clarity: 3, fix: "Add an example." };
const sessionId = "0f6d3a52-6a0e-4f0b-9d57-0d5a4c1f7e21";
const fetchMock = vi.fn<typeof fetch>();

function message(id: string, role: "user" | "assistant", text: string) {
  return { id, role, parts: [{ type: "text", text }] } satisfies ChatMessage;
}

const answer = message("1", "user", "My answer");
const feedback = message("2", "assistant", "Good answer");

function renderScore() {
  const onNotSaved = vi.fn();
  const { result } = renderHook(() =>
    useAnswerScore({ questionId: "js-1", sessionId, onNotSaved }),
  );
  const finishReply = (reply: ChatMessage, messages: ChatMessage[]) =>
    act(async () => result.current.scoreFirstAnswer(reply, messages));
  // The score that was requested, because these messages have none.
  const getScoring = () => result.current.getScoring([answer, feedback]);
  return { result, finishReply, getScoring, onNotSaved };
}

function sentAnswers() {
  return fetchMock.mock.calls.map(
    ([, init]) => JSON.parse(String(init?.body)) as unknown,
  );
}

beforeEach(() => {
  fetchMock
    .mockReset()
    .mockImplementation(async () => Response.json({ score, saved: true }));
  vi.stubGlobal("fetch", fetchMock);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

test("a score that comes with the feedback needs no request", async () => {
  const { result, finishReply } = renderScore();
  const scored: ChatMessage = {
    ...feedback,
    parts: [{ type: "data-score", data: score }, ...feedback.parts],
  };
  expect(result.current.getScoring([answer, scored])).toEqual({
    messageId: "2",
    state: { status: "done", score },
  });
  await finishReply(scored, [answer, scored]);

  const followUp = message("3", "user", "Explain the second point");
  const reply = message("4", "assistant", "Sure");
  await finishReply(reply, [answer, scored, followUp, reply]);
  expect(fetchMock).not.toHaveBeenCalled();
});

test("without a score in the reply, only the first answer gets a request", async () => {
  const { finishReply, getScoring } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() =>
    expect(getScoring()).toEqual({
      messageId: "2",
      answer: "My answer",
      state: { status: "done", score },
    }),
  );

  const followUp = message("3", "user", "Explain the second point");
  const reply = message("4", "assistant", "Sure");
  await finishReply(reply, [answer, feedback, followUp, reply]);
  expect(sentAnswers()).toEqual([
    { questionId: "js-1", answer: "My answer", sessionId },
  ]);
});

test("a reply that was stopped before any text gets no score", async () => {
  const { finishReply, getScoring } = renderScore();
  const empty = message("2", "assistant", "");
  await finishReply(empty, [answer, empty]);
  expect(getScoring()).toBeUndefined();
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
  const { result, finishReply, getScoring } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() =>
    expect(getScoring()?.state).toEqual({
      status: "error",
      message: apiErrors.AI_UNAVAILABLE.message,
      canRetry: true,
    }),
  );

  await act(async () => result.current.retryScore());
  expect(getScoring()?.state).toEqual({ status: "done", score });
  const [first, second] = sentAnswers();
  expect(second).toEqual(first);
});

test("without a connection, the message says so", async () => {
  fetchMock.mockRejectedValueOnce(new TypeError("Failed to fetch"));
  const { finishReply, getScoring } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() =>
    expect(getScoring()?.state).toMatchObject({
      status: "error",
      message: expect.stringContaining("No connection"),
    }),
  );
});

test("a new attempt keeps the last score and scores the next answer", async () => {
  const { result, finishReply, getScoring } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() => expect(getScoring()?.state.status).toBe("done"));

  act(() => result.current.startNewAttempt(score));
  expect(getScoring()).toBeUndefined();
  expect(result.current.previousScore).toEqual(score);

  const secondAnswer = message("5", "user", "My second answer");
  const secondFeedback = message("6", "assistant", "Better");
  await finishReply(secondFeedback, [secondAnswer, secondFeedback]);
  expect(sentAnswers()).toHaveLength(2);
});

test("the chat learns that a requested score isn't saved", async () => {
  const { finishReply, getScoring, onNotSaved } = renderScore();
  await finishReply(feedback, [answer, feedback]);
  await waitFor(() => expect(getScoring()?.state.status).toBe("done"));
  expect(onNotSaved).not.toHaveBeenCalled();

  fetchMock.mockResolvedValueOnce(Response.json({ score, saved: false }));
  const unsaved = renderScore();
  await unsaved.finishReply(feedback, [answer, feedback]);
  await waitFor(() => expect(unsaved.onNotSaved).toHaveBeenCalledOnce());
  // The user still sees the score.
  expect(unsaved.getScoring()?.state).toEqual({ status: "done", score });
});

test.each(["DAILY_LIMIT", "SESSION_NOT_FOUND"] as const)(
  "%s has no Retry, because it can't work",
  async (code) => {
    const { status, message } = apiErrors[code];
    fetchMock.mockResolvedValueOnce(
      Response.json({ error: { code, message } }, { status }),
    );
    const { finishReply, getScoring } = renderScore();
    await finishReply(feedback, [answer, feedback]);
    await waitFor(() =>
      expect(getScoring()?.state).toEqual({
        status: "error",
        message,
        canRetry: false,
      }),
    );
  },
);

test("a restored reply without a score offers Retry and sends nothing itself", async () => {
  const { result } = renderHook(() =>
    useAnswerScore({
      questionId: "js-1",
      sessionId,
      unscored: { messageId: "2", answer: "My answer", canRetry: true },
      onNotSaved: vi.fn(),
    }),
  );
  const getScoring = () => result.current.getScoring([answer, feedback]);
  expect(getScoring()).toMatchObject({
    messageId: "2",
    state: { status: "error", message: apiErrors.AI_BAD_FORMAT.message },
  });

  // A follow-up isn't a first answer.
  const followUp = message("3", "user", "Explain the second point");
  const reply = message("4", "assistant", "Sure");
  const messages = [answer, feedback, followUp, reply];
  await act(async () => result.current.scoreFirstAnswer(reply, messages));
  expect(fetchMock).not.toHaveBeenCalled();

  await act(async () => result.current.retryScore());
  expect(getScoring()?.state).toEqual({ status: "done", score });
  expect(sentAnswers()).toEqual([
    { questionId: "js-1", answer: "My answer", sessionId },
  ]);
});
