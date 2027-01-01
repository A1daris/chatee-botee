import Link from "next/link";
import type { TopicProgress } from "@/lib/db/progress";
import { isWeakTopic, listTopics } from "@/lib/progress";
import { MAX_RATING } from "@/lib/schemas/score";
import { topicNames } from "@/lib/topics";

export function ProgressList({ progress }: { progress: TopicProgress[] }) {
  if (progress.length === 0) {
    return (
      <p className="text-slate-600">
        You have no scores yet.{" "}
        <Link href="/" className="font-medium text-indigo-700 underline">
          Pick a topic to start
        </Link>
      </p>
    );
  }
  return (
    <ul className="space-y-3">
      {listTopics(progress).map(({ topic, progress }) => (
        <li
          key={topic}
          className="rounded-2xl border border-slate-300 bg-white p-4 shadow-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-x-4">
            <h2 className="font-semibold">{topicNames[topic]}</h2>
            {progress ? (
              <p>
                <span className="font-semibold">
                  {progress.average.toFixed(1)}
                </span>{" "}
                of {MAX_RATING}
              </p>
            ) : (
              <p className="text-slate-600">No scores yet</p>
            )}
          </div>
          {progress && (
            <>
              {/* Repeats the number above, so screen readers can skip it. */}
              <div
                aria-hidden="true"
                className="mt-2 h-3 overflow-hidden rounded-full border border-slate-500"
              >
                <div
                  className="h-full bg-indigo-600"
                  style={{ width: `${(progress.average / MAX_RATING) * 100}%` }}
                />
              </div>
              <p className="mt-2 text-sm text-slate-600">
                {progress.scoredSessions} scored{" "}
                {progress.scoredSessions === 1 ? "session" : "sessions"}
              </p>
              {isWeakTopic(progress) && (
                <p className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-1">
                  <span className="rounded-full border border-amber-700 bg-amber-50 px-3 py-0.5 text-sm font-medium text-amber-900">
                    Weak topic
                  </span>
                  <Link
                    href={`/practice/${topic}`}
                    className="py-1 font-medium text-indigo-700 underline-offset-4 hover:underline"
                  >
                    Practise {topicNames[topic]}
                  </Link>
                </p>
              )}
            </>
          )}
        </li>
      ))}
    </ul>
  );
}
