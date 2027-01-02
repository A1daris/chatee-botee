import { parsePartialJson, type UIMessageChunk } from "ai";
import { z } from "zod";
import type { Guide } from "@/lib/schemas/guide";

/** What the user can read of a guided reply. */
export interface ReadReply {
  text: string;
  /** Only when it is complete, so a part of a question is never shown or saved. */
  question?: string;
}

/** Turns the text of the model into the reply, also while it is being written. */
export type ReplyReader = (raw: string, isDone: boolean) => Promise<ReadReply>;

/** For the JSON of `guidedReplyRequest`. */
export function readGuidedReply(
  /** The last question, if the app asks it again. */
  keptQuestion?: string,
): ReplyReader {
  return async (raw, isDone) => {
    const { value, state } = await parsePartialJson(raw);
    const fields = z.record(z.string(), z.unknown()).safeParse(value).data;
    const text = z.string().safeParse(fields?.reply).data ?? "";
    const isComplete = isDone && state === "successful-parse";
    const question = keptQuestion ?? fields?.question;
    return {
      text,
      question:
        isComplete && typeof question === "string" && question.trim() !== ""
          ? question.trim()
          : undefined,
    };
  };
}

/** For a reply that is plain text. */
export const readPlainReply: ReplyReader = async (raw) => ({ text: raw });

/**
 * The stream for the browser: the guide together with the first text, then the
 * reply, and at the end the question as a text of its own.
 */
export function replyToMessage(read: ReplyReader, guide?: Guide) {
  let raw = "";
  let sentLength = 0;
  let hasStarted = false;

  return new TransformStream<UIMessageChunk, UIMessageChunk>({
    async transform(chunk, controller) {
      if (chunk.type === "text-start") return;
      if (chunk.type === "text-end") {
        if (!hasStarted) return;
        controller.enqueue(chunk);
        const { question } = await read(raw, true);
        if (!question) return;
        const id = `${chunk.id}-question`;
        controller.enqueue({ type: "text-start", id });
        controller.enqueue({ type: "text-delta", id, delta: question });
        controller.enqueue({ type: "text-end", id });
        return;
      }
      if (chunk.type !== "text-delta") return controller.enqueue(chunk);

      raw += chunk.delta;
      const { text } = await read(raw, false);
      if (text.length <= sentLength) return;
      if (!hasStarted) {
        hasStarted = true;
        if (guide) controller.enqueue({ type: "data-guide", data: guide });
        controller.enqueue({ type: "text-start", id: chunk.id });
      }
      controller.enqueue({ ...chunk, delta: text.slice(sentLength) });
      sentLength = text.length;
    },
  });
}
