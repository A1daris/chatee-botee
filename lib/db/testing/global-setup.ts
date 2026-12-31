import type { TestProject } from "vitest/node";
import { migrateTestDatabase, readTestDatabaseUrl } from "./database";

declare module "vitest" {
  export interface ProvidedContext {
    testDatabaseUrl: string;
  }
}

// Runs once, before the database tests. An error here stops the whole run.
export default async function setup(project: TestProject) {
  const url = readTestDatabaseUrl();
  await migrateTestDatabase(url);
  project.provide("testDatabaseUrl", url);
}
