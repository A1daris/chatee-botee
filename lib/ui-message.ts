import type { UIMessage } from "ai";
import type { SessionStatus } from "@/lib/schemas/chat";
import type { Score } from "@/lib/schemas/score";

/** A chat message. The reply to a first answer also has its score. */
export type ChatMessage = UIMessage<
  unknown,
  { score: Score; session: SessionStatus }
>;

export function getMessageText({ parts }: Pick<ChatMessage, "parts">) {
  return parts.map((part) => (part.type === "text" ? part.text : "")).join("");
}

export function getMessageScore({ parts }: ChatMessage) {
  return parts.find((part) => part.type === "data-score")?.data;
}
