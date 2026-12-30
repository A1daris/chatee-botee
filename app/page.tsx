import Link from "next/link";
import {
  EXAMPLE_QUESTION_ID,
  ExampleAnswer,
} from "@/components/example-answer";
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
      <h2 className="mt-8 text-xl font-semibold tracking-tight">
        Pick a topic
      </h2>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-5">
        {topicSchema.options.map((topic) => {
          const count = questions.filter((q) => q.topic === topic).length;
          return (
            <li key={topic}>
              <Link
                href={`/practice/${topic}`}
                className="block rounded-2xl border border-slate-200 bg-white p-4 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
              >
                <span className="block font-semibold">{topicNames[topic]}</span>
                <span className="mt-1 block text-sm text-slate-600">
                  {count} {count === 1 ? "question" : "questions"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      {example && (
        <div className="mt-8">
          <ExampleAnswer question={example} />
        </div>
      )}
    </div>
  );
}
