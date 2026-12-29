import { createGoogle } from "@ai-sdk/google";
import { createFakeModel } from "@/lib/ai/fake-model";

export class ModelConfigError extends Error {}

export function getModel() {
  if (process.env.FAKE_AI === "1") {
    // Next.js sets NODE_ENV to "production" in every build, also on Vercel.
    if (process.env.NODE_ENV === "production") {
      throw new ModelConfigError(
        "FAKE_AI works only with `npm run dev`. Remove it from the environment.",
      );
    }
    return createFakeModel();
  }

  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ModelConfigError(
      "GEMINI_API_KEY is missing. Copy .env.example to .env.local and add your key.",
    );
  }
  return createGoogle({ apiKey })("gemini-3.5-flash-lite");
}
