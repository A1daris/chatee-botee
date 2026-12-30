import type { UIMessage } from "ai";

export function getMessageText({ parts }: UIMessage) {
  return parts.map((part) => (part.type === "text" ? part.text : "")).join("");
}
