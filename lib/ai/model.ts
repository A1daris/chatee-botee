import { createGoogle } from "@ai-sdk/google";
import { defaultSettingsMiddleware, wrapLanguageModel } from "ai";
import { withBackup } from "@/lib/ai/backup";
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

  const { main, backup } = createGeminiModels();
  return withBackup(main, backup);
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
  const backup = wrapLanguageModel({
    model: google("gemini-3.6-flash"),
    middleware: defaultSettingsMiddleware({
      settings: {
        providerOptions: {
          // This model thinks more by default, and that would use up the output
          // tokens of the short replies. The main model is already on "minimal".
          google: { thinkingConfig: { thinkingLevel: "minimal" } },
        },
      },
    }),
  });
  return { main: google("gemini-3.5-flash-lite"), backup };
}
