import Link from "next/link";
import {
  EXAMPLE_QUESTION_ID,
  ExampleAnswer,
} from "@/components/example-answer";
import { TopicIcon } from "@/components/topic-icon";
import { questions } from "@/lib/questions";
import { topicSchema } from "@/lib/schemas/question";
import { topicNames } from "@/lib/topics";

export default function HomePage() {
  const example = questions.find((q) => q.id === EXAMPLE_QUESTION_ID);

  return (
    <div className="py-8 sm:py-12">
      <h1 className="text-3xl font-semibold tracking-tight text-balance sm:text-5xl">
        Practice for your frontend interview
      </h1>
      <p className="mt-4 text-slate-600 sm:text-lg">
        Answer senior questions about problems from real work. An AI interviewer
        tells you what is missing and scores your answer. Free, without an
        account.
      </p>
      <div className="mt-8 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-2">
        <h2 className="text-2xl font-semibold tracking-tight">
          Pick a topic to start
        </h2>
        <div className="flex gap-x-4">
          <Link
            href="/progress"
            className="py-1 font-medium text-indigo-700 underline-offset-4 hover:underline"
          >
            Your progress
          </Link>
          <Link
            href="/sessions"
            className="py-1 font-medium text-indigo-700 underline-offset-4 hover:underline"
          >
            Your sessions
          </Link>
        </div>
      </div>
      <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {topicSchema.options.map((topic) => {
          const count = questions.filter((q) => q.topic === topic).length;
          return (
            <li key={topic}>
              <Link
                href={`/practice/${topic}`}
                className="block rounded-2xl border border-slate-300 bg-white p-4 shadow-sm transition hover:border-indigo-500 hover:bg-indigo-50 hover:shadow-md motion-safe:hover:-translate-y-0.5"
              >
                <TopicIcon topic={topic} />
                <span className="mt-3 block font-semibold">
                  {topicNames[topic]}
                </span>
                <span className="mt-1 block text-sm text-slate-600">
                  {count} {count === 1 ? "question" : "questions"}
                </span>
                <span className="mt-3 block text-sm font-medium text-indigo-700">
                  Start <span aria-hidden="true">→</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {example && (
        <div className="mt-16">
          <ExampleAnswer question={example} />
        </div>
      )}
    </div>
  );
}
