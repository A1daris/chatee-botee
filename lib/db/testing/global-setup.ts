import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { DatabaseError, Pool } from "pg";
import type { TestProject } from "vitest/node";
import { getTestDatabaseUrl } from "./test-url";

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

const ENV_FILE = ".env.local";

// Runs once, before the database tests. An error here stops the whole run.
export default async function setup(project: TestProject) {
  const file = existsSync(ENV_FILE)
    ? parseEnv(readFileSync(ENV_FILE, "utf8"))
    : {};
  // A variable that is already set, as in CI, wins over the file.
  const url = getTestDatabaseUrl({ ...file, ...process.env });
  await runMigrations(url);
  project.provide("testDatabaseUrl", url);
}

async function runMigrations(connectionString: string) {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 10_000 });
  try {
    await migrate(drizzle({ client: pool }), {
      migrationsFolder: join(import.meta.dirname, "../migrations"),
    });
  } catch (error) {
    throw new Error(`The test database can't be used: ${describe(error)}`);
  } finally {
    await pool.end();
  }
}

/** A network error can have the address of the database, so only its code. */
function describe(error: unknown): string {
  // Drizzle puts the original error in `cause`.
  const cause = error instanceof Error && error.cause ? error.cause : error;
  if (cause instanceof DatabaseError) return cause.message;
  if (cause instanceof Error && "code" in cause) return String(cause.code);
  return "no connection. Check TEST_DATABASE_URL.";
}
