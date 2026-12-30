import { useRef, useState } from "react";
import type { UIMessage } from "ai";
import type { ScoreState } from "@/components/score-card";
import { apiErrors } from "@/lib/api-error";
import { errorResponseSchema } from "@/lib/schemas/error";
import { scoreResponseSchema, type Score } from "@/lib/schemas/score";
import { getMessageText } from "@/lib/ui-message";

/** Requests a score once per attempt at a question. */
export function useAnswerScore(questionId: string) {
  // Only the first answer gets a score. Later messages are follow-ups.
  const isRequestedRef = useRef(false);
  const [scoring, setScoring] = useState<{
    /** The feedback that the score card belongs to. */
    messageId: string;
    answer: string;
    state: ScoreState;
  }>();
  // The score before the last "Try again".
  const [previousScore, setPreviousScore] = useState<Score>();

  async function requestScore(messageId: string, answer: string) {
    setScoring({ messageId, answer, state: { status: "loading" } });
    const state = await fetchScore(questionId, answer);
    setScoring({ messageId, answer, state });
  }

  /** Call it after each reply. It ignores all but the first one with text. */
  function scoreFirstAnswer(feedback: UIMessage, messages: UIMessage[]) {
    // Without text, the user stopped before the feedback started.
    if (isRequestedRef.current || !getMessageText(feedback)) return;
    const answer = messages.findLast((message) => message.role === "user");
    if (!answer) return;
    isRequestedRef.current = true;
    void requestScore(feedback.id, getMessageText(answer));
  }

  function retryScore() {
    if (scoring) void requestScore(scoring.messageId, scoring.answer);
  }

  /** Forgets the score, so the next answer gets a new one. */
  function startNewAttempt() {
    if (scoring?.state.status === "done") setPreviousScore(scoring.state.score);
    setScoring(undefined);
    isRequestedRef.current = false;
  }

  return {
    scoring,
    previousScore,
    scoreFirstAnswer,
    retryScore,
    startNewAttempt,
  };
}

async function fetchScore(
  questionId: string,
  answer: string,
): Promise<ScoreState> {
  let response: Response;
  try {
    response = await fetch("/api/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ questionId, answer }),
    });
  } catch {
    return {
      status: "error",
      message: "No connection. Check your internet and try again.",
      canRetry: true,
    };
  }

  const body: unknown = await response.json().catch(() => null);
  const score = scoreResponseSchema.safeParse(body).data?.score;
  if (score) return { status: "done", score };

  const code =
    errorResponseSchema.safeParse(body).data?.error.code ?? "INTERNAL_ERROR";
  return {
    status: "error",
    message: apiErrors[code].message,
    // Another request on the same day can't work.
    canRetry: code !== "DAILY_LIMIT",
  };
}
