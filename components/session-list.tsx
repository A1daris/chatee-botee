"use client";

import { useRef } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import { apiErrors } from "@/lib/api-error";
import { errorResponseSchema } from "@/lib/schemas/error";
import { MAX_RATING } from "@/lib/schemas/score";
import {
  sessionListResponseSchema,
  type SessionListItem,
} from "@/lib/schemas/session";
import { topicNames } from "@/lib/topics";

export function SessionList() {
  const listRef = useRef<HTMLDivElement>(null);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: ["sessions"],
    queryFn: fetchSessions,
  });

  function retry() {
    // The button disappears, so move the focus to the list.
    listRef.current?.focus({ preventScroll: true });
    void refetch();
  }

  return (
    <div
      ref={listRef}
      role="region"
      aria-label="Saved sessions"
      tabIndex={-1}
      className="mt-6"
    >
      <div role="status">
        {isPending && (
          <p className="animate-pulse text-slate-600 motion-reduce:animate-none">
            Loading your sessions…
          </p>
        )}
      </div>
      {/* After a failed refresh, the last list stays under the error. */}
      {error && (
        <div
          role="alert"
          className="mb-4 rounded-2xl border border-red-200 bg-red-50 p-4 text-red-800"
        >
          <p>{error.message}</p>
          <button
            type="button"
            className="mt-3 rounded-full border border-red-300 bg-white px-5 py-2 text-sm font-medium transition-colors hover:bg-red-100"
            onClick={retry}
          >
            Retry
          </button>
        </div>
      )}
      {data?.length === 0 && (
        <p className="text-slate-600">
          You have no saved sessions yet.{" "}
          <Link href="/" className="font-medium text-indigo-700 underline">
            Pick a topic to start
          </Link>
        </p>
      )}
      {data && data.length > 0 && (
        <ul className="space-y-3">
          {data.map((session) => (
            <li key={session.id}>
              <SessionLink session={session} />
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function SessionLink({ session }: { session: SessionListItem }) {
  const { id, topic, question, updatedAt, score } = session;
  return (
    <Link
      href={`/practice/${topic}?session=${id}`}
      // Without this, every visible session sends a request.
      prefetch={false}
      className="block rounded-2xl border border-slate-300 bg-white p-4 shadow-sm transition hover:border-indigo-500 hover:bg-indigo-50"
    >
      <span className="flex flex-wrap justify-between gap-x-4 text-sm text-slate-600">
        <span className="font-semibold text-indigo-700">
          {topicNames[topic]}
        </span>{" "}
        <time dateTime={updatedAt}>{formatDate(updatedAt)}</time>
      </span>{" "}
      <span className="mt-2 line-clamp-3 font-medium wrap-anywhere">
        {question ?? "This question is no longer available."}
      </span>{" "}
      <span className="mt-2 block text-sm text-slate-600">
        {score
          ? `Correctness ${score.correctness} of ${MAX_RATING}, clarity ${score.clarity} of ${MAX_RATING}`
          : "No score"}
      </span>
    </Link>
  );
}

/** In the visitor's time zone. The list is never rendered on the server. */
function formatDate(date: string) {
  return new Intl.DateTimeFormat("en", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(date));
}

/** Throws an error with the text that the user sees. */
async function fetchSessions({
  signal,
}: {
  signal: AbortSignal;
}): Promise<SessionListItem[]> {
  let response: Response;
  try {
    response = await fetch("/api/sessions", { signal });
  } catch {
    throw new Error("No connection. Check your internet and try again.");
  }
  const body: unknown = await response.json().catch(() => null);
  const result = sessionListResponseSchema.safeParse(body).data;
  if (result) return result.sessions;

  const code = errorResponseSchema.safeParse(body).data?.error.code;
  throw new Error(apiErrors[code ?? "INTERNAL_ERROR"].message);
}
