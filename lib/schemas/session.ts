import { z } from "zod";
import { topicSchema } from "@/lib/schemas/question";
import { scoreSchema } from "@/lib/schemas/score";

export const sessionListItemSchema = z.object({
  id: z.uuid(),
  topic: topicSchema,
  /** Null if the question is no longer in the bank. */
  question: z.string().nullable(),
  /** The time of the last message, in UTC. */
  updatedAt: z.iso.datetime(),
  score: scoreSchema.pick({ correctness: true, clarity: true }).nullable(),
});

export type SessionListItem = z.infer<typeof sessionListItemSchema>;

export const sessionListResponseSchema = z.object({
  sessions: z.array(sessionListItemSchema),
});

export type SessionListResponse = z.infer<typeof sessionListResponseSchema>;
