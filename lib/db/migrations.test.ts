import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { generateDrizzleJson, generateMigration } from "drizzle-kit/api";
import { expect, test } from "vitest";
import * as schema from "@/lib/db/schema";
import journal from "./migrations/meta/_journal.json";

const FOLDER = join(import.meta.dirname, "migrations");
const files = readdirSync(FOLDER)
  .filter((name) => name.endsWith(".sql"))
  .sort();

// Only what is listed here may run. The old version of the app keeps running on
// the changed tables if the build fails, and saved data must survive.
const ALLOWED = [
  /^create table /i,
  /^create index /i,
  /^alter table \S+ add column /i,
];

// Postgres refuses these if the saved rows break the new rule, and then the
// production build stops. A table from the same file has no rows yet.
const ALLOWED_ON_NEW_TABLES = [
  /^create unique index \S+ on (\S+) /i,
  /^alter table (\S+) add constraint /i,
];

/** The statements that could break saved data or the running app. */
function findUnsafe(sql: string): string[] {
  const statements = sql
    .replace(/--.*$/gm, "")
    .split(";")
    .map((statement) => statement.replace(/\s+/g, " ").trim())
    .filter(Boolean);
  const newTables = statements.flatMap(
    (statement) => /^create table ("\w+") /i.exec(statement)?.[1] ?? [],
  );
  return statements.filter((statement) => !isSafe(statement, newTables));
}

function isSafe(statement: string, newTables: string[]): boolean {
  const isAllowed =
    ALLOWED.some((pattern) => pattern.test(statement)) ||
    ALLOWED_ON_NEW_TABLES.some((pattern) => {
      const table = pattern.exec(statement)?.[1];
      return table !== undefined && newTables.includes(table);
    });
  if (!isAllowed) return false;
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
  'ALTER TABLE "sessions" ADD CONSTRAINT "c" CHECK ("clarity" > 0);',
  'CREATE UNIQUE INDEX "i" ON "sessions" USING btree ("topic");',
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
  'CREATE INDEX "i" ON "sessions" USING btree ("topic");',
  'CREATE TABLE "t" ("a" text); ALTER TABLE "t" ADD CONSTRAINT "c" CHECK ("a" > 0);',
  'CREATE TABLE "t" ("a" text); CREATE UNIQUE INDEX "i" ON "t" USING btree ("a");',
])("allows: %s", (sql) => {
  expect(findUnsafe(sql)).toEqual([]);
});

// Drizzle runs only the files in the journal, and skips one that is older than
// the last one it ran. Neither gives an error.
test("the journal lists every SQL file, from old to new", () => {
  const { entries } = journal;
  expect(entries.map((entry) => `${entry.tag}.sql`)).toEqual(files);
  const times = entries.map((entry) => entry.when);
  expect(times).toEqual([...new Set(times)].sort((a, b) => a - b));
});

// Drizzle saves a snapshot of the tables next to each SQL file. Checking both
// steps, schema to snapshot and snapshot to SQL, finds a forgotten
// `npm run db:generate` and an SQL file that was changed by hand.
type Snapshot = ReturnType<typeof generateDrizzleJson>;

function readSnapshot(index: number): Snapshot {
  if (index < 0) return generateDrizzleJson({});
  const name = `${String(index).padStart(4, "0")}_snapshot.json`;
  return JSON.parse(readFileSync(join(FOLDER, "meta", name), "utf8"));
}

test("the last migration matches schema.ts", async () => {
  const changes = await generateMigration(
    readSnapshot(files.length - 1),
    generateDrizzleJson(schema),
  );
  expect(changes, "Run `npm run db:generate`").toEqual([]);
});

test.each(files)("%s is what drizzle-kit generated", async (name) => {
  const index = files.indexOf(name);
  const expected = await generateMigration(
    readSnapshot(index - 1),
    readSnapshot(index),
  );
  const statements = readFileSync(join(FOLDER, name), "utf8")
    .split("--> statement-breakpoint")
    .map((statement) => statement.trim());
  expect(statements).toEqual(expected.map((statement) => statement.trim()));
});
