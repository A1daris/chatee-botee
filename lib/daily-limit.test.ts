import { afterEach, beforeEach, expect, test, vi } from "vitest";

const VISITOR_ID = "3f0c8a52-6a0e-4f0b-9d57-0d5a4c1f7e21";

// Each test loads the files again, because the client keeps its pool.
beforeEach(() => {
  vi.resetModules();
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test.each([
  // Nothing listens on this port.
  ["is down", "postgresql://user:secret@127.0.0.1:1/test", "ECONNREFUSED"],
  ["has no URL", "", "DATABASE_URL is missing"],
])(
  "if the database %s, the request continues and the log has no values",
  async (_, url, reason) => {
    vi.stubEnv("DATABASE_URL", url);
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    const { countRequest } = await import("@/lib/daily-limit");

    expect(await countRequest(VISITOR_ID)).toBe(true);

    expect(log).toHaveBeenCalledOnce();
    const text = log.mock.calls.flat().join(" ");
    expect(text).toContain(`countRequest failed: ${reason}`);
    expect(text).not.toContain(VISITOR_ID);
    expect(text).not.toContain("secret");
  },
);
