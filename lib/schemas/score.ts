import { z } from "zod";

export const MAX_FIX_LENGTH = 300;

const ratingSchema = z.int().min(1).max(5);

export const scoreSchema = z.object({
  correctness: ratingSchema,
  clarity: ratingSchema,
  // One thing to improve.
  fix: z.string().trim().min(1).max(MAX_FIX_LENGTH),
});

export type Score = z.infer<typeof scoreSchema>;
