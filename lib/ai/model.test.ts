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
