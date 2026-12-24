import Link from "next/link";
import { questions } from "@/lib/questions";
import { topicSchema } from "@/lib/schemas/question";
import { topicNames } from "@/lib/topics";

export default function HomePage() {
  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight text-balance">
        Practice for your frontend interview
      </h1>
      <p className="mt-4 text-lg text-stone-600">
        Pick a topic to get an interview question.
      </p>
      <ul className="mt-8 grid gap-4 sm:grid-cols-2">
        {topicSchema.options.map((topic) => {
          const count = questions.filter((q) => q.topic === topic).length;
          return (
            <li key={topic}>
              <Link
                href={`/practice/${topic}`}
                className="block rounded-xl border border-stone-200 bg-white p-5 shadow-sm transition-colors hover:border-teal-700"
              >
                <span className="block text-lg font-semibold text-teal-800">
                  {topicNames[topic]}
                </span>
                <span className="mt-1 block text-sm text-stone-600">
                  {count} {count === 1 ? "question" : "questions"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
      <p className="mt-8 text-stone-600">
        You can also{" "}
        <Link
          href="/chat"
          className="font-medium text-teal-800 underline underline-offset-4 hover:text-teal-900"
        >
          try the chat
        </Link>
        .
      </p>
    </>
  );
}
