import { expect, test } from "vitest";
import { getTestDatabaseUrl } from "./test-url";

const DEV = "postgresql://user:secret@ep-dev-1.eu.aws.neon.tech/neondb";
const DEV_POOLED =
  "postgresql://user:secret@ep-dev-1-pooler.eu.aws.neon.tech/neondb?sslmode=verify-full";
const TEST =
  "postgresql://user:secret@ep-test-2-pooler.eu.aws.neon.tech/neondb?sslmode=verify-full";

function getError(env: Record<string, string>): string {
  try {
    getTestDatabaseUrl(env);
  } catch (error) {
    return String(error);
  }
  return "no error";
}

test("returns the test URL if it is another database", () => {
  expect(
    getTestDatabaseUrl({ TEST_DATABASE_URL: TEST, DATABASE_URL: DEV }),
  ).toBe(TEST);
  // As in CI.
  expect(getTestDatabaseUrl({ TEST_DATABASE_URL: TEST })).toBe(TEST);
});

test("never falls back to DATABASE_URL", () => {
  expect(getError({ DATABASE_URL: DEV })).toContain(
    "TEST_DATABASE_URL is missing",
  );
  expect(getError({ DATABASE_URL: DEV, TEST_DATABASE_URL: "" })).toContain(
    "TEST_DATABASE_URL is missing",
  );
});

test.each([
  ["the same URL", DEV, DEV],
  ["a pooled test URL", DEV_POOLED, DEV],
  ["a direct test URL", DEV, DEV_POOLED],
  ["a written-out default port", DEV.replace(".tech/", ".tech:5432/"), DEV],
])("refuses the development database: %s", (_, testUrl, devUrl) => {
  const error = getError({ TEST_DATABASE_URL: testUrl, DATABASE_URL: devUrl });
  expect(error).toContain("are the same database");
  expect(error).not.toContain("secret");
});

test("an invalid URL gives a clear error without the URL", () => {
  const error = getError({ TEST_DATABASE_URL: "user:secret@host" });
  expect(error).toContain("not a valid Postgres URL");
  expect(error).not.toContain("secret");
});
