import { afterEach, beforeEach, expect, test, vi } from "vitest";

// Nothing listens on this port, and a pool connects only for a query.
const TEST_URL = "postgresql://user:secret@127.0.0.1:1/test";

// Each test loads the file again, because it keeps the pool.
beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("a missing DATABASE_URL gives a clear error, but only on first use", async () => {
  vi.stubEnv("DATABASE_URL", "");
  const { getDb } = await import("@/lib/db/client");
  expect(() => getDb()).toThrow("DATABASE_URL is missing");
});

test("all calls share one pool", async () => {
  vi.stubEnv("DATABASE_URL", TEST_URL);
  const { getDb } = await import("@/lib/db/client");
  expect(getDb().$client).toBe(getDb().$client);
});

test("a closed idle connection doesn't stop the server or log the URL", async () => {
  vi.stubEnv("DATABASE_URL", TEST_URL);
  const log = vi.spyOn(console, "error").mockImplementation(() => {});
  const { getDb } = await import("@/lib/db/client");
  // Without a listener, emitting "error" throws.
  getDb().$client.emit("error", new Error(TEST_URL));
  expect(log).toHaveBeenCalledOnce();
  expect(log.mock.calls.flat().join(" ")).not.toContain("secret");
});
