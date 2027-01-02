import { APICallError } from "ai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { retryWhenBusy } from "@/evals/retry";

beforeEach(() => {
  vi.spyOn(console, "log").mockImplementation(() => {});
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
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
  const result = retryWhenBusy(minute);
  await vi.runAllTimersAsync();
  expect(await result).toBe("ok");

  const day = vi
    .fn<() => Promise<string>>()
    .mockRejectedValue(busy("Generate content requests per day limit"));
  await expect(retryWhenBusy(day)).rejects.toThrow("Busy");
  expect(day).toHaveBeenCalledOnce();
});
