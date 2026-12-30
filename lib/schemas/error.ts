import { z } from "zod";

export const errorCodeSchema = z.enum([
  "INVALID_REQUEST",
  "SESSION_NOT_FOUND",
  "DAILY_LIMIT",
  "AI_UNAVAILABLE",
  "AI_BAD_FORMAT",
  "AI_TIMEOUT",
  "INTERNAL_ERROR",
]);

export type ErrorCode = z.infer<typeof errorCodeSchema>;

export const errorResponseSchema = z.object({
  error: z.object({ code: errorCodeSchema, message: z.string() }),
});

export type ErrorResponse = z.infer<typeof errorResponseSchema>;
