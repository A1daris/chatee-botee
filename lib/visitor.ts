import { randomUUID } from "node:crypto";
import { cookies } from "next/headers";
import { z } from "zod";

const COOKIE_NAME = "visitor-id";
// As long as a session is kept after its last message, from section 6 of
// docs/spec.md.
const MAX_AGE_SECONDS = 90 * 24 * 60 * 60;

// Call the first two functions before the response starts, because a cookie is
// a response header.

/** For a chat request. Keeps the visitor's id for 90 more days. */
export async function renewVisitorId(): Promise<string> {
  const visitorId = (await readVisitorId()) ?? randomUUID();
  await saveVisitorId(visitorId);
  return visitorId;
}

/** For a score request. Creates an id only if there is no valid one. */
export async function ensureVisitorId(): Promise<string> {
  const savedId = await readVisitorId();
  if (savedId) return savedId;

  const visitorId = randomUUID();
  await saveVisitorId(visitorId);
  return visitorId;
}

/**
 * For a page, which can't set a cookie. Undefined if there is no valid id: a
 * visitor can change the cookie, and the database accepts only a UUID.
 */
export async function readVisitorId(): Promise<string | undefined> {
  const value = (await cookies()).get(COOKIE_NAME)?.value;
  return z.uuid().safeParse(value).data;
}

async function saveVisitorId(visitorId: string) {
  (await cookies()).set(COOKIE_NAME, visitorId, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: MAX_AGE_SECONDS,
  });
}
