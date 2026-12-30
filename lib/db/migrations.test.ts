import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, test } from "vitest";
import journal from "./migrations/meta/_journal.json";

const FOLDER = join(import.meta.dirname, "migrations");
const files = readdirSync(FOLDER).filter((name) => name.endsWith(".sql"));

// Only what is listed here may run. The old version of the app keeps running on
// the changed tables if the build fails, and saved data must survive.
const ALLOWED = [
  /^create table /i,
  /^create (unique )?index /i,
  /^alter table \S+ add column /i,
  /^alter table \S+ add constraint /i,
];

/** The statements that could break saved data or the running app. */
function findUnsafe(sql: string): string[] {
  return sql
    .replace(/--.*$/gm, "")
    .split(";")
    .map((statement) => statement.replace(/\s+/g, " ").trim())
    .filter((statement) => statement && !isSafe(statement));
}

function isSafe(statement: string): boolean {
  if (!ALLOWED.some((pattern) => pattern.test(statement))) return false;
  if (!/^alter table /i.test(statement)) return true;
  // One ALTER TABLE can hold several changes. Each needs its own statement.
  if (/, ?(add|alter|drop|rename)\b/i.test(statement)) return false;
  // Postgres refuses such a column if the table already has rows.
  const isRequiredColumn =
    / add column /i.test(statement) && / not null\b/i.test(statement);
  return !isRequiredColumn || / (default|generated) /i.test(statement);
}

test.each(files)("%s only adds things", (name) => {
  expect(findUnsafe(readFileSync(join(FOLDER, name), "utf8"))).toEqual([]);
});

test.each([
  'ALTER TABLE "sessions" DROP COLUMN "fix";',
  'ALTER TABLE "sessions" RENAME COLUMN "fix" TO "tip";',
  'ALTER TABLE "sessions" ALTER COLUMN "fix" SET DATA TYPE integer;',
  'ALTER TABLE "sessions" ADD COLUMN "a" text, DROP COLUMN "fix";',
  'ALTER TABLE "sessions" ADD COLUMN "a" text NOT NULL;',
  'DROP TABLE "sessions";',
  'TRUNCATE "sessions";',
  'DELETE FROM "sessions";',
  'UPDATE "sessions" SET "fix" = null;',
  'CREATE INDEX "i" ON "sessions" ("topic"); DROP TABLE "messages";',
])("finds the unsafe statement in: %s", (sql) => {
  expect(findUnsafe(sql)).toHaveLength(1);
});

test.each([
  'ALTER TABLE "sessions" ADD COLUMN "a" text;',
  `ALTER TABLE "sessions" ADD COLUMN "a" text DEFAULT 'x' NOT NULL;`,
])("allows: %s", (sql) => {
  expect(findUnsafe(sql)).toEqual([]);
});

// Drizzle runs only the files in the journal, and skips one that is older than
// the last one it ran. Neither gives an error.
test("the journal lists every SQL file, from old to new", () => {
  const { entries } = journal;
  expect(entries.map((entry) => `${entry.tag}.sql`)).toEqual(files.sort());
  const times = entries.map((entry) => entry.when);
  expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
});
