import type { UIMessage } from "ai";
import type { SessionStatus } from "@/lib/schemas/chat";
import type { Guide } from "@/lib/schemas/guide";
import type { Score } from "@/lib/schemas/score";

/**
 * A chat message. The reply to a first answer also has its score. A guided reply
 * has its guide, and the bot's question as a second text part.
 */
export type ChatMessage = UIMessage<
  unknown,
  { score: Score; session: SessionStatus; guide: Guide }
>;

/** All texts of a message. The question of a guided reply is the last paragraph. */
export function getMessageText(message: Pick<ChatMessage, "parts">) {
  return getTexts(message).join("\n\n");
}

/** The text without the question, which the score card shows. */
export function getReplyText(message: Pick<ChatMessage, "parts">) {
  return getTexts(message)[0];
}

/** The bot's question at the end of a guided reply. */
export function getMessageQuestion(message: Pick<ChatMessage, "parts">) {
  return getTexts(message)[1];
}

function getTexts({ parts }: Pick<ChatMessage, "parts">) {
  return parts.flatMap((part) =>
    part.type === "text" && part.text !== "" ? part.text : [],
  );
}

export function getMessageScore({ parts }: ChatMessage) {
  return parts.find((part) => part.type === "data-score")?.data;
}

/** The guide after a guided reply. */
export function getMessageGuide({ parts }: ChatMessage) {
  return parts.find((part) => part.type === "data-guide")?.data;
}

export function hasText(message: ChatMessage) {
  return getMessageText(message).trim() !== "";
}
