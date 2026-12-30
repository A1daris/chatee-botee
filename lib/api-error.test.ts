import { expect, test } from "vitest";
import { errorResponse } from "@/lib/api-error";
import { errorCodeSchema } from "@/lib/schemas/error";

// The table from section 6 of docs/spec.md.
const table = [
  [
    "INVALID_REQUEST",
    400,
    "Something is wrong with this message. Check it and send again.",
  ],
  ["SESSION_NOT_FOUND", 404, "This session no longer exists. Start a new one."],
  ["DAILY_LIMIT", 429, "You reached today's limit. Come back tomorrow."],
  ["AI_UNAVAILABLE", 502, "The AI is busy. Try again in a minute."],
  ["AI_BAD_FORMAT", 502, "The score didn't come through. Try again."],
  ["AI_TIMEOUT", 504, "This takes too long. Try again."],
  ["INTERNAL_ERROR", 500, "Something went wrong. Try again."],
] as const;

test.each(table)("%s has status %i", async (code, status, message) => {
  const response = errorResponse(code);
  expect(response.status).toBe(status);
  expect(await response.json()).toEqual({ error: { code, message } });
});

test("the table has every code", () => {
  expect(table.map(([code]) => code).sort()).toEqual(
    [...errorCodeSchema.options].sort(),
  );
});
