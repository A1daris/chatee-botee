import Link from "next/link";
import { notFound } from "next/navigation";
import { questions } from "@/lib/questions";
import { topicSchema } from "@/lib/schemas/question";
import { topicNames } from "@/lib/topics";

export default async function PracticePage({
  params,
  searchParams,
}: PageProps<"/practice/[topic]">) {
  const topic = topicSchema.safeParse((await params).topic);
  if (!topic.success) notFound();

  const topicQuestions = questions.filter((q) => q.topic === topic.data);
  const { question: questionId } = await searchParams;
  // No id, or an id that is not in this topic: start with the first question.
  const index = Math.max(
    topicQuestions.findIndex((q) => q.id === questionId),
    0,
  );
  const question = topicQuestions[index];
  if (!question) notFound();

  const next = topicQuestions[(index + 1) % topicQuestions.length];

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">
        {topicNames[topic.data]}
      </h1>
      <section
        aria-labelledby="question"
        className="mt-6 rounded-xl border border-stone-200 bg-white p-5 shadow-sm"
      >
        <p className="text-sm text-stone-600">
          Question {index + 1} of {topicQuestions.length} ·{" "}
          <span className="capitalize">{question.level}</span>
        </p>
        <h2 id="question" className="mt-2 text-lg leading-relaxed font-medium">
          {question.text}
        </h2>
      </section>
      {next && next.id !== question.id && (
        <Link
          href={`/practice/${topic.data}?question=${encodeURIComponent(next.id)}`}
          className="mt-6 inline-block rounded-lg bg-teal-700 px-5 py-3 font-medium text-white transition-colors hover:bg-teal-800"
        >
          Next question
        </Link>
      )}
    </>
  );
}
