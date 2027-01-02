import type { Score } from "@/lib/schemas/score";
import {
  getMessageGuide,
  getMessageQuestion,
  getMessageScore,
  hasText,
  type ChatMessage,
} from "@/lib/ui-message";

/** What the score card shows. */
export interface ScoreCardState {
  ratings: Pick<Score, "correctness" | "clarity">;
  /** The bot's question. Undefined while it is on its way, or after the end. */
  question?: string;
  /** True if the bot has nothing more to ask about. */
  isFinished: boolean;
  isAnswerShown: boolean;
}

/** The last reply that the user can read. An empty one was stopped too early. */
export function findLastReply(messages: ChatMessage[]) {
  return messages.findLast(
    (message) => message.role === "assistant" && hasText(message),
  );
}

/**
 * What the card shows, and the reply that it is under. Undefined without a score.
 * In a chat from before release 6, the score is from the first answer, and the
 * user has already read the full answer.
 */
export function getScoreCard(
  messages: ChatMessage[],
): (ScoreCardState & { messageId: string }) | undefined {
  const reply = findLastReply(messages);
  if (!reply) return;
  const guide = getMessageGuide(reply);
  if (guide) {
    const { correctness, clarity, isFinished, isAnswerShown } = guide;
    return {
      messageId: reply.id,
      ratings: { correctness, clarity },
      question: isFinished ? undefined : getMessageQuestion(reply),
      isFinished,
      isAnswerShown,
    };
  }
  const score = messages.map(getMessageScore).find(Boolean);
  return (
    score && {
      messageId: reply.id,
      ratings: score,
      isFinished: true,
      isAnswerShown: true,
    }
  );
}
