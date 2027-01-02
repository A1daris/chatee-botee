import { APICallError } from "ai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { retryWhenBusy } from "@/evals/retry";

vi.mock("node:timers/promises", () => ({ setTimeout: async () => {} }));

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
});
afterEach(() => {
  vi.restoreAllMocks();
});

function busy(responseBody: string) {
  return new APICallError({
    message: "Busy",
    url: "https://example.com",
    requestBodyValues: {},
    statusCode: 429,
    responseBody,
  });
}

test("a busy model gets another try, but not when the day's quota is used up", async () => {
  const minute = vi
    .fn<() => Promise<string>>()
    .mockRejectedValueOnce(busy("requests per minute"))
    .mockResolvedValue("ok");
  expect(await retryWhenBusy(minute)).toBe("ok");

  const day = vi
    .fn<() => Promise<string>>()
    .mockRejectedValue(busy("Generate content requests per day limit"));
  await expect(retryWhenBusy(day)).rejects.toThrow("Busy");
  expect(day).toHaveBeenCalledOnce();
});
