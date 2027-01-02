import "server-only";
import { and, count, eq, gt, isNotNull, sql } from "drizzle-orm";
import { getDb } from "@/lib/db/client";
import { logDatabaseError } from "@/lib/db/errors";
import { sessions } from "@/lib/db/schema";
import { topicSchema, type Topic } from "@/lib/schemas/question";
import { expiryTime } from "@/lib/sessions";

export interface TopicProgress {
  topic: Topic;
  /** From 1 to 5, already rounded to one decimal. */
  average: number;
  scoredSessions: number;
}

/**
 * This visitor's average for each topic that has a score, in no fixed order. It
 * uses the ratings of the first answers, without the bot's help. The
 * rules are in "Progress page" in section 5 of docs/spec.md.
 */
export async function readProgress(
  visitorId: string,
): Promise<TopicProgress[] | "unavailable"> {
  // Sessions from before release 6 have only the last ratings, which are also
  // the first ones. A sum with a null is null, so the two pairs never mix.
  const firstSum = sql`(${sessions.firstCorrectness} + ${sessions.firstClarity})`;
  const lastSum = sql`(${sessions.correctness} + ${sessions.clarity})`;
  try {
    const rows = await getDb()
      .select({
        topic: sessions.topic,
        // Postgres calculates with decimals here, so a half always rounds up.
        average:
          sql`round(avg(coalesce(${firstSum}, ${lastSum}) / 2.0), 1)`.mapWith(
            Number,
          ),
        scoredSessions: count(),
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.visitorId, visitorId),
          gt(sessions.updatedAt, expiryTime),
          // The database makes sure that the other ratings are set too.
          isNotNull(sessions.correctness),
        ),
      )
      .groupBy(sessions.topic);
    return rows.flatMap((row) => {
      // The app no longer has this topic, so there is nothing to practise.
      const topic = topicSchema.safeParse(row.topic).data;
      return topic ? [{ ...row, topic }] : [];
    });
  } catch (error) {
    logDatabaseError("readProgress", error);
    return "unavailable";
  }
}
