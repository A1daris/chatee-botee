import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { ensureVisitorId, renewVisitorId } from "@/lib/visitor";

const { jar, setCookie } = vi.hoisted(() => {
  const jar = new Map<string, string>();
  const setCookie = vi.fn((name: string, value: string, options: object) => {
    void options;
    jar.set(name, value);
  });
  return { jar, setCookie };
});

vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) =>
      jar.has(name) ? { name, value: jar.get(name) } : undefined,
    set: setCookie,
  }),
}));

const SAVED_ID = "3f2b8c1e-5d4a-4e6f-9a7b-1c2d3e4f5a6b";
const UUID = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;

beforeEach(() => {
  jar.clear();
  setCookie.mockClear();
});

afterEach(() => {
  vi.unstubAllEnvs();
});

const functions = [
  ["renewVisitorId", renewVisitorId],
  ["ensureVisitorId", ensureVisitorId],
] as const;

test.each(functions)(
  "%s: a new visitor gets their own id",
  async (_, getId) => {
    const first = await getId();
    expect(first).toMatch(UUID);
    expect(jar.get("visitor-id")).toBe(first);

    jar.clear();
    expect(await getId()).not.toBe(first);
  },
);

test.each(functions)("%s: a saved id doesn't change", async (_, getId) => {
  jar.set("visitor-id", SAVED_ID);
  expect(await getId()).toBe(SAVED_ID);
  expect(jar.get("visitor-id")).toBe(SAVED_ID);
});

test.each(functions)("%s: an invalid id is replaced", async (_, getId) => {
  for (const value of ["", "1", `${SAVED_ID}'`]) {
    jar.set("visitor-id", value);
    const visitorId = await getId();
    expect(visitorId).toMatch(UUID);
    expect(jar.get("visitor-id")).toBe(visitorId);
  }
});

test("a chat request keeps the id for 90 more days, a score request doesn't", async () => {
  jar.set("visitor-id", SAVED_ID);
  await ensureVisitorId();
  expect(setCookie).not.toHaveBeenCalled();

  await renewVisitorId();
  expect(setCookie).toHaveBeenCalledWith(
    "visitor-id",
    SAVED_ID,
    expect.objectContaining({ maxAge: 7_776_000 }),
  );
});

test.each([
  ["production", true],
  ["development", false],
])("the cookie options in %s", async (env, secure) => {
  vi.stubEnv("NODE_ENV", env);
  await ensureVisitorId();
  expect(setCookie).toHaveBeenCalledWith("visitor-id", expect.any(String), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    maxAge: 7_776_000,
  });
});
