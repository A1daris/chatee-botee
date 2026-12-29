import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { countRequest } from "@/lib/daily-limit";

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

beforeEach(() => {
  jar.clear();
  setCookie.mockClear();
  vi.useFakeTimers({ now: new Date("2026-12-26T12:00:00Z") });
});

afterEach(() => {
  vi.useRealTimers();
});

async function useWholeLimit() {
  for (let i = 0; i < 30; i++) expect(await countRequest()).toBe(true);
}

test("a visitor has 30 requests per day", async () => {
  await useWholeLimit();
  expect(await countRequest()).toBe(false);
});

test("the day changes at midnight UTC", async () => {
  await useWholeLimit();
  vi.setSystemTime(new Date("2026-12-26T23:59:59Z"));
  expect(await countRequest()).toBe(false);
  vi.setSystemTime(new Date("2026-12-27T00:00:00Z"));
  expect(await countRequest()).toBe(true);
});

test("browser code can't read the cookie", async () => {
  await countRequest();
  expect(setCookie).toHaveBeenCalledWith(
    "daily-requests",
    "2026-12-26:1",
    expect.objectContaining({ httpOnly: true }),
  );
});

test("a broken cookie counts as 0", async () => {
  jar.set("daily-requests", "2026-12-26:-5");
  await countRequest();
  expect(jar.get("daily-requests")).toBe("2026-12-26:1");
});
