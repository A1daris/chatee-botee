import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { drizzle } from "drizzle-orm/node-postgres";
import { migrate } from "drizzle-orm/node-postgres/migrator";
import { DatabaseError, Pool } from "pg";
import { getTestDatabaseUrl } from "./test-url";

// For the unit tests and the browser tests. Both run in the project folder.
const ENV_FILE = ".env.local";
const MIGRATIONS_FOLDER = join("lib", "db", "migrations");

/** Throws if there is no database that is only for tests. */
export function readTestDatabaseUrl(): string {
  const file = existsSync(ENV_FILE)
    ? parseEnv(readFileSync(ENV_FILE, "utf8"))
    : {};
  // A variable that is already set, as in CI, wins over the file.
  return getTestDatabaseUrl({ ...file, ...process.env });
}

export async function migrateTestDatabase(connectionString: string) {
  const pool = new Pool({ connectionString, connectionTimeoutMillis: 10_000 });
  try {
    await migrate(drizzle({ client: pool }), {
      migrationsFolder: MIGRATIONS_FOLDER,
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
