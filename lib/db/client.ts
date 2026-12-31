import "server-only";
import { attachDatabasePool } from "@vercel/functions";
import { drizzle, type NodePgDatabase } from "drizzle-orm/node-postgres";
import { Pool } from "pg";

// From "When the database is down" in docs/spec.md.
const DATABASE_TIMEOUT_MS = 3000;

export class DatabaseConfigError extends Error {}

type Database = NodePgDatabase & { $client: Pool };

let db: Database | undefined;

/**
 * The database, with one connection pool for the whole server. The first call
 * creates it, because `next build` loads the route files without DATABASE_URL.
 */
export function getDb(): Database {
  db ??= drizzle({ client: createPool() });
  return db;
}

/**
 * Runs all queries of `run`, or none of them. Drizzle's own transaction() can
 * keep a connection forever or give it back in the middle of a transaction
 * when a query times out. Here, any error closes the connection, and Postgres
 * then undoes the changes.
 */
export async function runTransaction<T>(
  run: (tx: NodePgDatabase) => Promise<T>,
): Promise<T> {
  const client = await getDb().$client.connect();
  // The running query already reports a lost connection. Without a listener,
  // the same error also stops the server.
  const ignoreError = () => {};
  client.on("error", ignoreError);
  let isDone = false;
  try {
    await client.query("begin");
    const result = await run(drizzle({ client }));
    await client.query("commit");
    isDone = true;
    return result;
  } finally {
    if (isDone) client.off("error", ignoreError);
    client.release(!isDone);
  }
}

function createPool() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new DatabaseConfigError(
      "DATABASE_URL is missing. Copy it from Neon to .env.local, see .env.example.",
    );
  }
  const pool = new Pool({
    connectionString,
    // By default, both wait without a limit.
    connectionTimeoutMillis: DATABASE_TIMEOUT_MS,
    query_timeout: DATABASE_TIMEOUT_MS,
  });
  // Neon closes idle connections when it suspends the database. Without this
  // listener, that stops the server. The pool replaces the connection itself.
  pool.on("error", () => console.error("Database: an idle connection closed"));
  // Vercel pauses the function between requests, and then the pool can't close
  // idle connections. This keeps the function awake until they are closed.
  attachDatabasePool(pool);
  return pool;
}
