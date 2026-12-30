import { generateText, Output, streamText } from "ai";
import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { FAKE_FEEDBACK, FAKE_JUDGMENT } from "@/lib/ai/fake-model";
import { getModel, ModelConfigError } from "@/lib/ai/model";
import { judgmentSchema } from "@/lib/schemas/score";

beforeEach(() => {
  vi.stubEnv("GEMINI_API_KEY", "");
  vi.stubEnv("FAKE_AI", "1");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

test("the fake model gives fixed feedback and a valid judgment without a key", async () => {
  const model = getModel();
  const { text } = streamText({ model, prompt: "My answer" });
  expect(await text).toBe(FAKE_FEEDBACK);

  const { output } = await generateText({
    model,
    prompt: "My answer",
    output: Output.object({ schema: judgmentSchema }),
  });
  expect(output).toEqual(FAKE_JUDGMENT);
});

test("the fake model can't be switched on in production", () => {
  vi.stubEnv("NODE_ENV", "production");
  // With a key too, so the error can only come from FAKE_AI.
  vi.stubEnv("GEMINI_API_KEY", "key");
  expect(getModel).toThrow(ModelConfigError);
  expect(getModel).toThrow("FAKE_AI");
});

test("without FAKE_AI, a missing key is an error", () => {
  vi.stubEnv("FAKE_AI", "");
  expect(getModel).toThrow("GEMINI_API_KEY is missing");
});

test("when the quota is used up, the second model gets the request", async () => {
  vi.stubEnv("FAKE_AI", "");
  vi.stubEnv("GEMINI_API_KEY", "key");
  vi.spyOn(console, "warn").mockImplementation(() => {});
  const fetchMock = vi
    .spyOn(globalThis, "fetch")
    .mockResolvedValueOnce(Response.json({}, { status: 429 }))
    .mockResolvedValueOnce(
      Response.json({
        candidates: [
          {
            content: { role: "model", parts: [{ text: "Good" }] },
            finishReason: "STOP",
          },
        ],
      }),
    );

  const { text } = await generateText({
    model: getModel(),
    prompt: "My answer",
    maxRetries: 0,
  });

  expect(text).toBe("Good");
  const [first, second] = fetchMock.mock.calls;
  expect(String(first?.[0])).toContain("gemini-3.5-flash-lite:");
  expect(String(second?.[0])).toContain("gemini-3.6-flash:");
  expect(String(second?.[1]?.body)).toContain('"thinkingLevel":"minimal"');
});
