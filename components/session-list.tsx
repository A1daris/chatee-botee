"use client";

import { useRef } from "react";
import Link from "next/link";
import {
  useMutation,
  useMutationState,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { DeleteSessionButton } from "@/components/delete-session-button";
import { apiErrors } from "@/lib/api-error";
import { errorResponseSchema, type ErrorCode } from "@/lib/schemas/error";
import { MAX_RATING } from "@/lib/schemas/score";
import {
  sessionListResponseSchema,
  type SessionListItem,
} from "@/lib/schemas/session";
import { topicNames } from "@/lib/topics";

const QUERY_KEY = ["sessions"];
const DELETE_KEY = ["delete-session"];

export function SessionList() {
  const listRef = useRef<HTMLDivElement>(null);
  const { data, error, isPending, refetch } = useQuery({
    queryKey: QUERY_KEY,
    queryFn: fetchSessions,
  });
  const { deleteSession, deletions } = useDeleteSession();
  // Hidden and not removed, so a session whose delete fails is in its old place.
  const sessions = data?.filter(({ id }) => deletions.get(id) !== "pending");

  function retry() {
    // The button disappears, so move the focus to the list.
    listRef.current?.focus({ preventScroll: true });
    void refetch();
  }

  function deleteAt(index: number) {
    const session = sessions?.[index];
    if (!session) return;
    // The session disappears with its focused button. The focus goes to a link
    // and not to another Delete button, so a second Enter deletes nothing.
    const links = listRef.current?.querySelectorAll<HTMLElement>("li a");
    const target = links?.[index + 1] ?? links?.[index - 1] ?? listRef.current;
    target?.focus();
    deleteSession(session.id);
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
      {sessions?.length === 0 && (
        <p className="text-slate-600">
          You have no saved sessions yet.{" "}
          <Link href="/" className="font-medium text-indigo-700 underline">
            Pick a topic to start
          </Link>
        </p>
      )}
      {sessions && sessions.length > 0 && (
        <ul className="space-y-3">
          {sessions.map((session, index) => {
            const deletion = deletions.get(session.id);
            return (
              <li key={session.id}>
                <div className="relative">
                  <SessionLink session={session} />
                  <DeleteSessionButton
                    description={`the ${topicNames[session.topic]} chat from ${formatDate(session.updatedAt)}`}
                    onDelete={() => deleteAt(index)}
                  />
                </div>
                {deletion instanceof Error && (
                  <p role="alert" className="mt-2 text-sm text-red-800">
                    This chat wasn&apos;t deleted. {deletion.message}
                  </p>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

/**
 * Deletes sessions, also several at the same time. `deletions` has the state of
 * the last try for each session id: "pending", or the error.
 */
function useDeleteSession() {
  const queryClient = useQueryClient();
  const { mutate } = useMutation({
    mutationKey: DELETE_KEY,
    mutationFn: requestDelete,
    // The session stays hidden until this function ends.
    onSuccess: async (_result, id) => {
      // A list that is loading now can still have the session.
      await queryClient.cancelQueries({ queryKey: QUERY_KEY });
      queryClient.setQueryData<SessionListItem[]>(QUERY_KEY, (list) =>
        list?.filter((session) => session.id !== id),
      );
      // An older session can now be one of the last 50.
      void queryClient.invalidateQueries({ queryKey: QUERY_KEY });
    },
  });
  const states = useMutationState({
    filters: { mutationKey: DELETE_KEY },
    select: ({ state }) => ({
      id: state.variables as string,
      result: state.status === "pending" ? "pending" : state.error,
    }),
  });
  // A later try replaces an earlier one.
  const deletions = new Map(states.map(({ id, result }) => [id, result]));
  return { deleteSession: mutate, deletions };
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
      {/* The space on the right is for the Delete button. */}
      <span className="mt-2 block pr-18 text-sm text-slate-600">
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
  const response = await request("/api/sessions", { signal });
  const body: unknown = await response.json().catch(() => null);
  const result = sessionListResponseSchema.safeParse(body).data;
  if (result) return result.sessions;
  throw new Error(apiErrors[readErrorCode(body)].message);
}

/** Throws an error with the text that the user sees. */
async function requestDelete(id: string): Promise<void> {
  const response = await request(`/api/sessions/${id}`, { method: "DELETE" });
  if (response.ok) return;

  const code = readErrorCode(await response.json().catch(() => null));
  // Already deleted, for example in another tab.
  if (code === "SESSION_NOT_FOUND") return;
  throw new Error(apiErrors[code].message);
}

async function request(url: string, init: RequestInit): Promise<Response> {
  try {
    return await fetch(url, init);
  } catch {
    throw new Error("No connection. Check your internet and try again.");
  }
}

function readErrorCode(body: unknown): ErrorCode {
  return (
    errorResponseSchema.safeParse(body).data?.error.code ?? "INTERNAL_ERROR"
  );
}
