import { cookies } from "next/headers";

// Chat and score requests together, from section 6 of docs/spec.md.
const DAILY_LIMIT = 30;
const COOKIE_NAME = "daily-requests";

// Counts a request in a cookie. Returns false when the limit is already used.
// Call it before the response starts, because a cookie is a response header.
export async function countRequest() {
  const cookieStore = await cookies();
  const today = new Date().toISOString().slice(0, 10); // UTC
  const used = readCount(cookieStore.get(COOKIE_NAME)?.value, today);
  if (used >= DAILY_LIMIT) return false;

  cookieStore.set(COOKIE_NAME, `${today}:${used + 1}`, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    maxAge: 24 * 60 * 60,
  });
  return true;
}

// The value looks like "2026-12-26:5". Another day or a broken value is 0.
function readCount(value = "", today: string) {
  const [date, count = ""] = value.split(":");
  return date === today && /^\d+$/.test(count) ? Number(count) : 0;
}
