import { getTableConfig, PgDialect } from "drizzle-orm/pg-core";
import { expect, test } from "vitest";
import { messages, sessions } from "@/lib/db/schema";

test("deleting a session also deletes its messages", () => {
  const { foreignKeys } = getTableConfig(messages);
  expect(foreignKeys).toHaveLength(1);
  expect(foreignKeys[0].reference().foreignTable).toBe(sessions);
  expect(foreignKeys[0].onDelete).toBe("cascade");
});

test("a score is saved as a whole or not at all", () => {
  const { checks } = getTableConfig(sessions);
  expect(checks).toHaveLength(1);
  expect(new PgDialect().sqlToQuery(checks[0].value).sql).toBe(
    'num_nonnulls("sessions"."correctness", "sessions"."clarity", "sessions"."fix") in (0, 3)',
  );
});

test("an index covers the list of one visitor's sessions", () => {
  const { indexes } = getTableConfig(sessions);
  expect(indexes).toHaveLength(1);
  expect(indexes[0].config.columns).toMatchObject([
    { name: "visitor_id" },
    { name: "updated_at", indexConfig: { order: "desc", nulls: "first" } },
  ]);
});
