import { sql } from "drizzle-orm";
import {
  bigint,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uuid,
} from "drizzle-orm/pg-core";

// The tables from section 6 of docs/spec.md. After a change here, run
// `npm run db:generate` and commit the new SQL file.

export const sessions = pgTable(
  "sessions",
  {
    // Created by the browser.
    id: uuid("id").primaryKey(),
    visitorId: uuid("visitor_id").notNull(),
    // No foreign key, because the question bank is a file.
    questionId: text("question_id").notNull(),
    // Stays known if the question leaves the bank.
    topic: text("topic").notNull(),
    correctness: smallint("correctness"),
    clarity: smallint("clarity"),
    fix: text("fix"),
    // The ratings of the first answer. Null in sessions from before release 6,
    // where `correctness` and `clarity` are from the first answer too.
    firstCorrectness: smallint("first_correctness"),
    firstClarity: smallint("first_clarity"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
    // The time of the last message.
    updatedAt: timestamp("updated_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [
    index("sessions_visitor_id_updated_at_idx").on(
      table.visitorId,
      // Drizzle's default is "nulls last", but `order by updated_at desc` means
      // "nulls first", and Postgres uses the index order only if they match.
      table.updatedAt.desc().nullsFirst(),
    ),
    check(
      "sessions_score_all_or_none",
      sql`num_nonnulls(${table.correctness}, ${table.clarity}, ${table.fix}) in (0, 3)`,
    ),
  ],
);

export const messages = pgTable(
  "messages",
  {
    sessionId: uuid("session_id")
      .notNull()
      .references(() => sessions.id, { onDelete: "cascade" }),
    // The AI SDK message id. The browser creates some of them, so an id is
    // unique only within its session.
    id: text("id").notNull(),
    // Gives the order.
    position: bigint("position", {
      mode: "number",
    }).generatedAlwaysAsIdentity(),
    role: text("role", { enum: ["user", "assistant"] }).notNull(),
    text: text("text").notNull(),
    // The bot's question at the end of a reply, and the `Guide` after it. Check
    // the guide with its schema, because an older version can have saved it.
    question: text("question"),
    guide: jsonb("guide"),
    createdAt: timestamp("created_at", { withTimezone: true })
      .notNull()
      .defaultNow(),
  },
  (table) => [primaryKey({ columns: [table.sessionId, table.id] })],
);

export const dailyRequests = pgTable(
  "daily_requests",
  {
    visitorId: uuid("visitor_id").notNull(),
    // UTC.
    day: date("day").notNull(),
    // Chat and score requests together.
    count: integer("count").notNull(),
  },
  (table) => [primaryKey({ columns: [table.visitorId, table.day] })],
);
