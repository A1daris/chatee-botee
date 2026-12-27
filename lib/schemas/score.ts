import { z } from "zod";
import { MAX_MESSAGE_LENGTH } from "@/lib/schemas/chat";

export const MAX_FIX_LENGTH = 300;
export const MAX_RATING = 5;

export const scoreRequestSchema = z.object({
  questionId: z.string().min(1),
  // The answer is a chat message, so it has the same limit.
  answer: z.string().trim().min(1).max(MAX_MESSAGE_LENGTH),
});

const ratingSchema = z.int().min(1).max(MAX_RATING);

export const scoreSchema = z.object({
  correctness: ratingSchema,
  clarity: ratingSchema,
  // One thing to improve.
  fix: z.string().trim().min(1).max(MAX_FIX_LENGTH),
});

export type Score = z.infer<typeof scoreSchema>;

export const scoreResponseSchema = z.object({ score: scoreSchema });

export type ScoreResponse = z.infer<typeof scoreResponseSchema>;
