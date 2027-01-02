import { z } from "zod";
import { guideSchema } from "@/lib/schemas/guide";
import { MAX_MESSAGE_LENGTH } from "@/lib/schemas/limits";

export const MAX_MESSAGES = 10;
// Above any reply of 1,300 tokens, so it only stops made-up assistant messages.
export const MAX_REPLY_LENGTH = 8000;

const textPartSchema = z.object({ type: z.literal("text"), text: z.string() });

// An AI SDK UI message, limited to what this app uses. There is no "system"
// role, so a request can't add instructions for the model.
const chatMessageSchema = z.object({
  id: z.string().min(1).max(64),
  role: z.enum(["user", "assistant"]),
  // The AI SDK adds other parts, such as "step-start". Keep only the text.
  parts: z
    .array(z.looseObject({ type: z.string() }))
    .transform((parts) => parts.filter((part) => part.type === "text"))
    .pipe(z.array(textPartSchema)),
});

type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatRequestSchema = z
  .object({
    questionId: z.string().min(1),
    // The browser creates it for each new chat. Without it, nothing is saved.
    sessionId: z.uuid().optional(),
    // Asks for a guided reply. Until task 6.10, the old browser code sends none.
    guided: z.boolean().default(false),
    // It came with the last reply. A first answer has none.
    guide: guideSchema.optional(),
    // For "Show the answer".
    showAnswer: z.boolean().default(false),
    messages: z
      .array(chatMessageSchema)
      .min(1)
      .max(MAX_MESSAGES)
      .refine((messages) => messages.at(-1)?.role === "user", {
        error: "The last message must be from the user",
      })
      .refine((messages) => messages.every(hasValidLength), {
        error: "A message is empty or too long",
      })
      // A reply that was stopped early can be empty, and the model rejects it.
      .transform((messages) => messages.filter((m) => getText(m) !== "")),
  })
  .refine(
    ({ guided, guide, showAnswer, messages }) =>
      !showAnswer ||
      (guided && guide && messages.some(({ role }) => role === "assistant")),
    { error: "There is no talk whose answer could be shown" },
  );

export type ChatRequest = z.infer<typeof chatRequestSchema>;

/** Tells the browser if the chat is being saved. */
export const sessionStatusSchema = z.object({ saved: z.boolean() });

export type SessionStatus = z.infer<typeof sessionStatusSchema>;

function getText({ parts }: ChatMessage) {
  return parts
    .map((part) => part.text)
    .join("")
    .trim();
}

function hasValidLength(message: ChatMessage) {
  const { length } = getText(message);
  if (message.role === "assistant") return length <= MAX_REPLY_LENGTH;
  return length >= 1 && length <= MAX_MESSAGE_LENGTH;
}
