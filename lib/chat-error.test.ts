import { APICallError } from "ai";
import { expect, test } from "vitest";
import { apiErrors } from "@/lib/api-error";
import { getChatErrorText } from "@/lib/chat-error";

function responseError(responseBody: string) {
  return new APICallError({
    message: "failed",
    url: "/api/chat",
    requestBodyValues: undefined,
    statusCode: 500,
    responseBody,
  });
}

test("no connection has its own message", () => {
  expect(getChatErrorText(new TypeError("Failed to fetch"))).toContain(
    "No connection",
  );
});

test("an error response shows the server's message", () => {
  const message = apiErrors.DAILY_LIMIT.message;
  const body = JSON.stringify({ error: { code: "DAILY_LIMIT", message } });
  expect(getChatErrorText(responseError(body))).toBe(message);
});

test("a response that isn't ours shows the general message", () => {
  const general = apiErrors.INTERNAL_ERROR.message;
  expect(getChatErrorText(responseError("<html>"))).toBe(general);
  expect(getChatErrorText(responseError("{}"))).toBe(general);
});

test("a stream that fails sends the code as its text", () => {
  const { AI_TIMEOUT, AI_UNAVAILABLE } = apiErrors;
  expect(getChatErrorText(new Error("AI_TIMEOUT"))).toBe(AI_TIMEOUT.message);
  expect(getChatErrorText(new Error("socket closed"))).toBe(
    AI_UNAVAILABLE.message,
  );
});
