import { createGoogle } from "@ai-sdk/google";

export class ModelConfigError extends Error {}

export function getModel() {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new ModelConfigError(
      "GEMINI_API_KEY is missing. Copy .env.example to .env.local and add your key.",
    );
  }
  return createGoogle({ apiKey })("gemini-flash-lite-latest");
}
