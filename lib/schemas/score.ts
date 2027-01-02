import { z } from "zod";
import { MAX_MESSAGE_LENGTH } from "@/lib/schemas/limits";

export const MAX_FIX_LENGTH = 300;
export const MAX_RATING = 5;
// More than any question has, so it only stops numbers that make no sense.
export const MAX_KEY_POINTS = 20;

export const scoreRequestSchema = z.object({
  questionId: z.string().min(1),
  // The answer is a chat message, so it has the same limit.
  answer: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
  // The session that the score is saved in. Without it, nothing is saved.
  sessionId: z.uuid().optional(),
});

export type ScoreRequest = z.infer<typeof scoreRequestSchema>;

export const ratingSchema = z.int().min(1).max(MAX_RATING);

// One thing to improve.
const fixSchema = z.string().trim().min(1).max(MAX_FIX_LENGTH);

export const scoreSchema = z.object({
  correctness: ratingSchema,
  clarity: ratingSchema,
  fix: fixSchema,
});

export type Score = z.infer<typeof scoreSchema>;

// What the AI model decides. `lib/score.ts` calculates `correctness` from it, so
// a friendly model can't give a high score to an answer with a mistake.
export const judgmentSchema = z.object({
  // Numbers from the list of key points in the prompt.
  coveredPoints: z.array(z.int().min(1).max(MAX_KEY_POINTS)),
  wrongStatements: z.array(z.string()),
  clarity: ratingSchema,
  fix: fixSchema,
});

export type Judgment = z.infer<typeof judgmentSchema>;

// The judgment and the feedback for a first answer. The order matters: the model
// writes the fields in this order, so the feedback follows from the judgment.
export const verdictSchema = judgmentSchema.extend({
  // What the feedback adds to the answer: each correction and missing point. The
  // stronger answer must have all of them, so the model lists them first.
  additions: z.array(z.string()),
  feedback: z.string().trim().min(1),
});

export const scoreResponseSchema = z.object({
  score: scoreSchema,
  /** Tells the browser if the score is in the database. */
  saved: z.boolean(),
});

export type ScoreResponse = z.infer<typeof scoreResponseSchema>;
