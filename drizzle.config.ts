import { existsSync } from "node:fs";
import { defineConfig } from "drizzle-kit";

// Next.js reads .env.local itself, but drizzle-kit doesn't. A variable that is
// already set, as on Vercel, wins over the file.
if (existsSync(".env.local")) process.loadEnvFile(".env.local");

const url = process.env.DATABASE_URL;

// `db:generate` only compares files, so it works without a database.
if (!url && process.argv.includes("migrate")) {
  throw new Error(
    "DATABASE_URL is missing. Copy it from Neon to .env.local, see .env.example.",
  );
}

export default defineConfig({
  dialect: "postgresql",
  schema: "./lib/db/schema.ts",
  out: "./lib/db/migrations",
  ...(url && { dbCredentials: { url } }),
});
