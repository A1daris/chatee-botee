import { afterAll, inject } from "vitest";
import { getDb } from "@/lib/db/client";

// The code under test calls getDb(), which reads DATABASE_URL. In these tests
// it must never be the development database.
process.env.DATABASE_URL = inject("testDatabaseUrl");

afterAll(() => getDb().$client.end());
