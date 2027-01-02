import { createGoogle } from "@ai-sdk/google";
import { withBackup, type IsReadable } from "@/lib/ai/backup";
import { createFakeModel } from "@/lib/ai/fake-model";

export class ModelConfigError extends Error {}

/**
 * `isReadable` is for a stream whose first text isn't for the user, and
 * `mainTimeoutMs` is how long the first model can take.
 */
export function getModel(isReadable?: IsReadable, mainTimeoutMs?: number) {
  if (process.env.FAKE_AI === "1") {
    // Next.js sets NODE_ENV to "production" in every build, also on Vercel.
    if (process.env.NODE_ENV === "production") {
      throw new ModelConfigError(
        "FAKE_AI works only with `npm run dev`. Remove it from the environment.",
      );
    }
    return createFakeModel();
  }

  const { main, backup } = createGeminiModels();
  return withBackup(main, backup, isReadable, mainTimeoutMs);
}

/** Each model alone, so the scoring test can check them one by one. */
export function createGeminiModels() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ModelConfigError(
      "GEMINI_API_KEY is missing. Copy .env.example to .env.local and add your key.",
    );
  }
  const google = createGoogle({ apiKey });
  // Like the main model, it is a Lite model that hardly thinks before it answers.
  // A slower one doesn't fit into the time that is left after the first failure.
  const backup = google("gemini-3.1-flash-lite");
  return { main: google("gemini-3.5-flash-lite"), backup };
}
