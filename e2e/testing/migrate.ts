import {
  migrateTestDatabase,
  readTestDatabaseUrl,
} from "@/lib/db/testing/database";

// Runs once, before the browser tests that need a database.
export default async function setup() {
  await migrateTestDatabase(readTestDatabaseUrl());
}
