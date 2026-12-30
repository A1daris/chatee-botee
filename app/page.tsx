import Link from "next/link";
import { questions } from "@/lib/questions";
import { topicSchema } from "@/lib/schemas/question";
import { topicNames } from "@/lib/topics";

export default function HomePage() {
  return (
    <div className="py-12 sm:py-20">
      <h1 className="text-4xl font-semibold sm:text-5xl tracking-tight text-balance">
        Practice for your frontend interview
      </h1>
      <p className="mt-4 text-lg text-slate-600">
        Pick a topic to get an interview question.
      </p>
      <ul className="mt-10 grid gap-3 sm:grid-cols-2">
        {topicSchema.options.map((topic) => {
          const count = questions.filter((q) => q.topic === topic).length;
          return (
            <li key={topic}>
              <Link
                href={`/practice/${topic}`}
                className="block rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition hover:border-indigo-300 hover:shadow-md"
              >
                <span className="block text-lg font-semibold">
                  {topicNames[topic]}
                </span>
                <span className="mt-1 block text-sm text-slate-600">
                  {count} {count === 1 ? "question" : "questions"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
