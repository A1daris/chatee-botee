import { z } from "zod";

export const MAX_MESSAGES = 10;
export const MAX_MESSAGE_LENGTH = 4000;
// Above any reply of 800 tokens, so it only stops made-up assistant messages.
export const MAX_REPLY_LENGTH = 8000;

const textPartSchema = z.object({ type: z.literal("text"), text: z.string() });

// An AI SDK UI message, limited to what this app uses. There is no "system"
// role, so a request can't add instructions for the model.
const chatMessageSchema = z.object({
  id: z.string(),
  role: z.enum(["user", "assistant"]),
  // The AI SDK adds other parts, such as "step-start". Keep only the text.
  parts: z
    .array(z.looseObject({ type: z.string() }))
    .transform((parts) => parts.filter((part) => part.type === "text"))
    .pipe(z.array(textPartSchema)),
});

export type ChatMessage = z.infer<typeof chatMessageSchema>;

export const chatRequestSchema = z.object({
  questionId: z.string().min(1),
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
});

export type ChatRequest = z.infer<typeof chatRequestSchema>;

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
