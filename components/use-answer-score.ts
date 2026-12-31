import { useRef, useState } from "react";
import type { ScoreState } from "@/components/score-card";
import { apiErrors } from "@/lib/api-error";
import type { UnscoredReply } from "@/lib/restore-chat";
import { errorResponseSchema } from "@/lib/schemas/error";
import {
  scoreResponseSchema,
  type Score,
  type ScoreRequest,
} from "@/lib/schemas/score";
import {
  getMessageScore,
  getMessageText,
  type ChatMessage,
} from "@/lib/ui-message";

interface Scoring {
  /** The feedback that the score card belongs to. */
  messageId: string;
  state: ScoreState;
}

/**
 * Finds the score that comes with the feedback for the first answer. If it is
 * missing there, requests one, once per attempt at a question.
 */
export function useAnswerScore({
  questionId,
  sessionId,
  unscored,
  onNotSaved,
}: {
  questionId: string;
  /** Undefined if the chat isn't being saved. */
  sessionId: string | undefined;
  /** A restored first reply without a saved score. The card offers Retry. */
  unscored?: UnscoredReply;
  /** Called when a requested score isn't in the database. */
  onNotSaved: () => void;
}) {
  // Only the first answer gets a score. Later messages are follow-ups.
  const isRequestedRef = useRef(unscored !== undefined);
  const [requested, setRequested] = useState<
    (Scoring & { answer: string }) | undefined
  >(
    unscored && {
      messageId: unscored.messageId,
      answer: unscored.answer,
      state: {
        status: "error",
        message: apiErrors.AI_BAD_FORMAT.message,
        canRetry: unscored.canRetry,
      },
    },
  );
  // The score before the last "Try again".
  const [previousScore, setPreviousScore] = useState<Score>();

  async function requestScore(messageId: string, answer: string) {
    setRequested({ messageId, answer, state: { status: "loading" } });
    const { state, saved } = await fetchScore({
      questionId,
      answer,
      sessionId,
    });
    setRequested({ messageId, answer, state });
    if (saved === false) onNotSaved();
  }

  function getScoring(messages: ChatMessage[]): Scoring | undefined {
    return findSentScore(messages) ?? requested;
  }

  /** Call it after each reply. It requests a score only if there is none. */
  function scoreFirstAnswer(feedback: ChatMessage, messages: ChatMessage[]) {
    if (isRequestedRef.current || findSentScore(messages)) return;
    // Without text, the user stopped before the feedback started.
    if (!getMessageText(feedback)) return;
    const answer = messages.findLast((message) => message.role === "user");
    if (!answer) return;
    isRequestedRef.current = true;
    void requestScore(feedback.id, getMessageText(answer));
  }

  function retryScore() {
    if (requested) void requestScore(requested.messageId, requested.answer);
  }

  /** Forgets all but the last score, so the next answer gets a new one. */
  function startNewAttempt(lastScore: Score) {
    setPreviousScore(lastScore);
    setRequested(undefined);
    isRequestedRef.current = false;
  }

  return {
    getScoring,
    previousScore,
    scoreFirstAnswer,
    retryScore,
    startNewAttempt,
  };
}

function findSentScore(messages: ChatMessage[]): Scoring | undefined {
  for (const message of messages) {
    const score = getMessageScore(message);
    if (score) {
      return { messageId: message.id, state: { status: "done", score } };
    }
  }
}

async function fetchScore(
  request: ScoreRequest,
): Promise<{ state: ScoreState; saved?: boolean }> {
  let response: Response;
  try {
    response = await fetch("/api/score", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(request),
    });
  } catch {
    return {
      state: {
        status: "error",
        message: "No connection. Check your internet and try again.",
        canRetry: true,
      },
    };
  }

  const body: unknown = await response.json().catch(() => null);
  const result = scoreResponseSchema.safeParse(body).data;
  if (result) {
    return {
      state: { status: "done", score: result.score },
      saved: result.saved,
    };
  }

  const code =
    errorResponseSchema.safeParse(body).data?.error.code ?? "INTERNAL_ERROR";
  return {
    state: {
      status: "error",
      message: apiErrors[code].message,
      // Another request on the same day, or for a deleted session, can't work.
      canRetry: code !== "DAILY_LIMIT" && code !== "SESSION_NOT_FOUND",
    },
  };
}
