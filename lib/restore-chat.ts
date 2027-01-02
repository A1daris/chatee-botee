import type { SavedSession } from "@/lib/sessions";
import type { ChatMessage } from "@/lib/ui-message";

/** The first saved reply, if its score is missing. */
export interface UnscoredReply {
  messageId: string;
  /** The user message that the reply belongs to. */
  answer: string;
  canRetry: boolean;
}

export interface RestoredChat {
  messages: ChatMessage[];
  /** The last user message, if it has no reply. Its text goes into the form. */
  unanswered?: { id: string; text: string };
  unscored?: UnscoredReply;
}

/**
 * Turns a saved session into the start of a chat, with the rules from "Saved
 * sessions" in section 5 of docs/spec.md.
 */
export function restoreChat(
  session: Pick<SavedSession, "messages" | "score">,
  /** False if the question is no longer in the bank. */
  canAnswer: boolean,
): RestoredChat {
  const saved = session.messages;
  // In a guided chat, each reply has its own ratings. Those of the session are
  // the last ones, so they don't belong to the first reply.
  const isGuided = saved.some(({ guide }) => guide);
  const score = isGuided ? null : session.score;
  const last = saved.at(-1);
  const unanswered = canAnswer && last?.role === "user" ? last : undefined;
  const shown = unanswered ? saved.slice(0, -1) : saved;

  const replyIndex = shown.findIndex(({ role }) => role === "assistant");
  const reply = shown[replyIndex];
  // Only user messages come before the first reply.
  const answer = shown[replyIndex - 1];

  return {
    messages: shown.map(({ id, role, text, question, guide }) => ({
      id,
      role,
      parts: [
        // The same part that comes with a new reply.
        ...(score && id === reply?.id
          ? [{ type: "data-score" as const, data: score }]
          : []),
        ...(guide ? [{ type: "data-guide" as const, data: guide }] : []),
        { type: "text", text },
        ...(question ? [{ type: "text" as const, text: question }] : []),
      ],
    })),
    unanswered: unanswered && { id: unanswered.id, text: unanswered.text },
    unscored:
      !score && !isGuided && reply && answer
        ? { messageId: reply.id, answer: answer.text, canRetry: canAnswer }
        : undefined,
  };
}
