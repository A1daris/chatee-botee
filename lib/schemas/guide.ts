import { z } from "zod";
import { MAX_KEY_POINTS, ratingSchema } from "@/lib/schemas/score";

export const MAX_MISTAKES = 3;
export const MAX_MISTAKE_LENGTH = 200;
export const MAX_QUESTION_LENGTH = 200;

const pointNumbersSchema = z
  .array(z.int().min(1).max(MAX_KEY_POINTS))
  .max(MAX_KEY_POINTS)
  .refine((numbers) => new Set(numbers).size === numbers.length, {
    error: "A key point is there twice",
  });

// The state of a talk after a reply, from section 6 of docs/spec.md. The browser
// sends it back with the next message, so it has limits.
export const guideSchema = z.object({
  /** Key points that count, by their number in the question bank. */
  covered: pointNumbersSchema,
  /** Key points that the bot explained. They don't count. */
  explained: pointNumbersSchema,
  /** Mistakes that nobody has corrected yet, as short quotes. The oldest first. */
  mistakes: z
    .array(z.string().trim().min(1).max(MAX_MISTAKE_LENGTH))
    .max(MAX_MISTAKES),
  /** How much help the open question gives. */
  step: z.literal([1, 2, 3]),
  correctness: ratingSchema,
  clarity: ratingSchema,
  /** True if the bot has nothing more to ask about. */
  isFinished: z.boolean(),
  isAnswerShown: z.boolean(),
});

export type Guide = z.infer<typeof guideSchema>;

// What is in one message of a talk. `lib/guide.ts` decides what follows from it.
export const messageJudgmentSchema = z.object({
  /** "stuck" is for "I don't know", "question" for a question to the bot. */
  kind: z.enum(["answer", "stuck", "question", "other"]),
  /** Numbers from the list of key points in the prompt. */
  coveredPoints: z.array(z.int().min(1).max(MAX_KEY_POINTS)),
  wrongStatements: z.array(z.string()),
  /** Numbers from the list of open mistakes in the prompt, from 1. */
  correctedMistakes: z.array(z.int().min(1).max(MAX_MISTAKES)),
  clarity: ratingSchema,
});

export type MessageJudgment = z.infer<typeof messageJudgmentSchema>;

// The same, as the AI model writes it. Models list a mistake again when the user
// repeats it, so each statement says if it is new. `judgeMessage` drops the others.
export const writtenJudgmentSchema = messageJudgmentSchema.extend({
  wrongStatements: z.array(
    z.object({
      quote: z.string(),
      /** The number of the open mistake that it repeats, or 0. */
      repeats: z.int().min(0).max(MAX_MISTAKES),
    }),
  ),
});

// What the AI model writes in a talk. The question is apart, for the score card.
export const replySchema = z.object({ reply: z.string().trim().min(1) });

// The model writes the fields in this order, so it first names what it must not say.
export const replyWithQuestionSchema = z.object({
  /** Words that would give the answer away. The user never sees them. */
  avoid: z.array(z.string()),
  ...replySchema.shape,
  question: z.string().trim().min(1).max(MAX_QUESTION_LENGTH),
});

export type GuidedReply = z.infer<typeof replySchema> & {
  /** Left out when the app repeats the last question, or the talk is finished. */
  question?: string;
};
