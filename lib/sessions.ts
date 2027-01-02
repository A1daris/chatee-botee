import "server-only";
import { and, asc, desc, eq, gt, gte, lt, lte, sql } from "drizzle-orm";
import { getDb, runTransaction } from "@/lib/db/client";
import { logDatabaseError } from "@/lib/db/errors";
import { dailyRequests, messages, sessions } from "@/lib/db/schema";
import { topicSchema, type Question, type Topic } from "@/lib/schemas/question";
import type { Score } from "@/lib/schemas/score";

// "Retention" in section 6 of docs/spec.md: 90 days after the last message.
export const expiryTime = sql`now() - interval '90 days'`;

// From `GET /api/sessions` in section 6 of docs/spec.md.
const MAX_LISTED_SESSIONS = 50;

interface NewMessage {
  id: string;
  text: string;
}

/** A saved user message, with the place that is kept free for its reply. */
export interface SavedMessage {
  sessionId: string;
  position: number;
  replyPosition: number;
}

const scoreColumns = {
  correctness: sessions.correctness,
  clarity: sessions.clarity,
  fix: sessions.fix,
};

// Changes only a session without a score, so the first saved score stays, also
// if two requests run at the same time.
const firstScore = ({ correctness, clarity, fix }: Score) => ({
  correctness: sql`coalesce(${sessions.correctness}, ${correctness})`,
  clarity: sql`coalesce(${sessions.clarity}, ${clarity})`,
  fix: sql`coalesce(${sessions.fix}, ${fix})`,
  // An older session can have a score without these.
  firstCorrectness: sql`coalesce(${sessions.firstCorrectness}, ${sessions.correctness}, ${correctness})`,
  firstClarity: sql`coalesce(${sessions.firstClarity}, ${sessions.clarity}, ${clarity})`,
});

const noScore = {
  correctness: null,
  clarity: null,
  fix: null,
  firstCorrectness: null,
  firstClarity: null,
};

/** The database makes sure that the columns are all set or all null. */
function toSavedScore({
  correctness,
  clarity,
  fix,
}: Pick<typeof sessions.$inferSelect, keyof Score>): Score | null {
  if (correctness === null || clarity === null || fix === null) return null;
  return { correctness, clarity, fix };
}

/**
 * Finds this visitor's session. One of another visitor is also "missing", but
 * with `isTaken`, because its id can't be used for a new session.
 */
export async function findSession(
  visitorId: string,
  sessionId: string,
): Promise<
  | { status: "found"; questionId: string; score: Score | null }
  | { status: "missing"; isTaken: boolean }
  | { status: "unavailable" }
> {
  try {
    const [session] = await getDb()
      .select({
        visitorId: sessions.visitorId,
        questionId: sessions.questionId,
        ...scoreColumns,
      })
      .from(sessions)
      .where(
        and(eq(sessions.id, sessionId), gt(sessions.updatedAt, expiryTime)),
      );
    if (session?.visitorId !== visitorId) {
      return { status: "missing", isTaken: session !== undefined };
    }
    return {
      status: "found",
      questionId: session.questionId,
      score: toSavedScore(session),
    };
  } catch (error) {
    logDatabaseError("findSession", error);
    return { status: "unavailable" };
  }
}

export interface SavedSession {
  questionId: string;
  topic: string;
  score: Score | null;
  /** In the order of the chat. */
  messages: Pick<typeof messages.$inferSelect, "id" | "role" | "text">[];
}

/**
 * Reads this visitor's whole session. "missing" doesn't say if the session
 * belongs to another visitor.
 */
export async function readSession(
  visitorId: string,
  sessionId: string,
): Promise<SavedSession | "missing" | "unavailable"> {
  try {
    // One query, so the score and the messages are from the same moment.
    const rows = await getDb()
      .select({
        session: {
          questionId: sessions.questionId,
          topic: sessions.topic,
          ...scoreColumns,
        },
        message: { id: messages.id, role: messages.role, text: messages.text },
      })
      .from(sessions)
      .leftJoin(messages, eq(messages.sessionId, sessions.id))
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.visitorId, visitorId),
          gt(sessions.updatedAt, expiryTime),
        ),
      )
      .orderBy(asc(messages.position));
    const session = rows[0]?.session;
    if (!session) return "missing";
    return {
      questionId: session.questionId,
      topic: session.topic,
      score: toSavedScore(session),
      messages: rows.flatMap(({ message }) => message ?? []),
    };
  } catch (error) {
    logDatabaseError("readSession", error);
    return "unavailable";
  }
}

export interface ListedSession {
  id: string;
  questionId: string;
  topic: Topic;
  score: Score | null;
  updatedAt: Date;
}

/** This visitor's last sessions, newest first. */
export async function listSessions(
  visitorId: string,
): Promise<ListedSession[] | "unavailable"> {
  try {
    const rows = await getDb()
      .select({
        id: sessions.id,
        questionId: sessions.questionId,
        topic: sessions.topic,
        updatedAt: sessions.updatedAt,
        ...scoreColumns,
      })
      .from(sessions)
      .where(
        and(
          eq(sessions.visitorId, visitorId),
          gt(sessions.updatedAt, expiryTime),
        ),
      )
      .orderBy(desc(sessions.updatedAt))
      .limit(MAX_LISTED_SESSIONS);
    return rows.flatMap(({ id, questionId, updatedAt, ...row }) => {
      // A topic that the app no longer has can't be opened, and it must not
      // break the rest of the list.
      const topic = topicSchema.safeParse(row.topic).data;
      if (!topic) return [];
      return { id, questionId, topic, updatedAt, score: toSavedScore(row) };
    });
  } catch (error) {
    logDatabaseError("listSessions", error);
    return "unavailable";
  }
}

/**
 * Saves a user message. If its id is already saved in the session, the new text
 * replaces the old one and the later messages are deleted. For a first answer,
 * all its ratings are deleted too, because they belong to the old text.
 */
export async function saveUserMessage(
  visitorId: string,
  {
    sessionId,
    question,
    message,
    isNewSession,
    isFirstAnswer,
  }: {
    sessionId: string;
    question: Pick<Question, "id" | "topic">;
    message: NewMessage;
    /** Without it, a session that was deleted meanwhile doesn't come back. */
    isNewSession: boolean;
    /** True if the message gets a score. */
    isFirstAnswer: boolean;
  },
): Promise<SavedMessage | "missing" | "unavailable"> {
  // First, because the id can be that of an expired session.
  if (isNewSession) await deleteExpiredRows();
  try {
    return await runTransaction(async (tx) => {
      if (isNewSession) {
        await tx
          .insert(sessions)
          .values({
            id: sessionId,
            visitorId,
            questionId: question.id,
            topic: question.topic,
          })
          .onConflictDoNothing();
      }
      // Also locks the session, so its messages change one request at a time.
      const [session] = await tx
        .update(sessions)
        .set({ updatedAt: sql`now()` })
        .where(
          and(
            eq(sessions.id, sessionId),
            eq(sessions.visitorId, visitorId),
            gt(sessions.updatedAt, expiryTime),
          ),
        )
        .returning({ id: sessions.id });
      if (!session) return "missing";

      const [resent] = await tx
        .select({ position: messages.position })
        .from(messages)
        .where(
          and(eq(messages.sessionId, sessionId), eq(messages.id, message.id)),
        );
      if (resent) {
        await tx
          .delete(messages)
          .where(
            and(
              eq(messages.sessionId, sessionId),
              gte(messages.position, resent.position),
            ),
          );
        if (isFirstAnswer) {
          await tx
            .update(sessions)
            .set(noScore)
            .where(
              and(
                eq(sessions.id, sessionId),
                eq(sessions.visitorId, visitorId),
              ),
            );
        }
      }

      const [saved] = await tx
        .insert(messages)
        .values({ sessionId, id: message.id, role: "user", text: message.text })
        .returning({ position: messages.position });
      // After Stop, the next message can be saved before this reply. The reply
      // still belongs before it, so take its position now.
      const { rows } = await tx.execute<{ position: string }>(
        sql`select nextval(pg_get_serial_sequence('messages', 'position')) as position`,
      );
      if (!saved || !rows[0]) throw new Error("The query returned no row");
      return {
        sessionId,
        position: saved.position,
        replyPosition: Number(rows[0].position),
      };
    });
  } catch (error) {
    logDatabaseError("saveUserMessage", error);
    return "unavailable";
  }
}

/**
 * Saves the reply to a user message, and the score that came with it. Returns false if it isn't saved: the
 * database failed, or the session was deleted or the message sent again.
 */
export async function saveReply(
  visitorId: string,
  { sessionId, position, replyPosition }: SavedMessage,
  reply: NewMessage,
  score?: Score,
): Promise<boolean> {
  try {
    return await runTransaction(async (tx) => {
      // Locks the session, so the message can't be replaced before the insert.
      const [session] = await tx
        .update(sessions)
        .set({ updatedAt: sql`now()` })
        .where(
          and(eq(sessions.id, sessionId), eq(sessions.visitorId, visitorId)),
        )
        .returning({ id: sessions.id });
      if (!session) return false;

      // A message that was sent again has a new position.
      const [answered] = await tx
        .select({ id: messages.id })
        .from(messages)
        .where(
          and(
            eq(messages.sessionId, sessionId),
            eq(messages.position, position),
          ),
        );
      if (!answered) return false;

      await tx.insert(messages).overridingSystemValue().values({
        sessionId,
        id: reply.id,
        position: replyPosition,
        role: "assistant",
        text: reply.text,
      });
      if (score) {
        await tx
          .update(sessions)
          .set(firstScore(score))
          .where(
            and(eq(sessions.id, sessionId), eq(sessions.visitorId, visitorId)),
          );
      }
      return true;
    });
  } catch (error) {
    logDatabaseError("saveReply", error);
    return false;
  }
}

/**
 * Saves a score that didn't come with the reply. Returns the score that is in
 * the session now, which can be an earlier one. `updatedAt` doesn't change,
 * because it is the time of the last message.
 */
export async function saveScore(
  visitorId: string,
  sessionId: string,
  score: Score,
): Promise<Score | "missing" | "unavailable"> {
  try {
    const [session] = await getDb()
      .update(sessions)
      .set(firstScore(score))
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.visitorId, visitorId),
          gt(sessions.updatedAt, expiryTime),
        ),
      )
      .returning(scoreColumns);
    return (session && toSavedScore(session)) ?? "missing";
  } catch (error) {
    logDatabaseError("saveScore", error);
    return "unavailable";
  }
}

/**
 * Deletes this visitor's session. The database deletes its messages too.
 * "missing" doesn't say if the session belongs to another visitor.
 */
export async function deleteSession(
  visitorId: string,
  sessionId: string,
): Promise<"deleted" | "missing" | "unavailable"> {
  try {
    const deleted = await getDb()
      .delete(sessions)
      .where(
        and(
          eq(sessions.id, sessionId),
          eq(sessions.visitorId, visitorId),
          gt(sessions.updatedAt, expiryTime),
        ),
      )
      .returning({ id: sessions.id });
    return deleted.length > 0 ? "deleted" : "missing";
  } catch (error) {
    logDatabaseError("deleteSession", error);
    return "unavailable";
  }
}

/**
 * Deletes the expired sessions of all visitors and the request counts of
 * earlier days. If it fails, the next new session tries again.
 */
export async function deleteExpiredRows(): Promise<void> {
  const today = new Date().toISOString().slice(0, 10); // UTC
  try {
    await getDb().delete(sessions).where(lte(sessions.updatedAt, expiryTime));
    await getDb().delete(dailyRequests).where(lt(dailyRequests.day, today));
  } catch (error) {
    logDatabaseError("deleteExpiredRows", error);
  }
}
