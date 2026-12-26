import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PracticeChat } from "@/components/practice-chat";
import { questions } from "@/lib/questions";
import { topicSchema } from "@/lib/schemas/question";
import { topicNames } from "@/lib/topics";

export async function generateMetadata({
  params,
}: PageProps<"/practice/[topic]">): Promise<Metadata> {
  const topic = topicSchema.safeParse((await params).topic);
  if (!topic.success) notFound();
  return { title: `${topicNames[topic.data]} practice` };
}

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
      <p className="mt-4 text-sm text-stone-600">
        Your answers are sent to Google&apos;s Gemini API. Google can use them
        to improve its products. Don&apos;t enter personal data.
      </p>
      <div className="mt-6">
        {/* The key starts a new chat when the question changes. */}
        <PracticeChat key={question.id} questionId={question.id} />
      </div>
      {next && next.id !== question.id && (
        <Link
          href={`/practice/${topic.data}?question=${encodeURIComponent(next.id)}`}
          className="mt-6 inline-block rounded-lg border border-teal-700 px-5 py-3 font-medium text-teal-800 transition-colors hover:bg-teal-50"
        >
          Next question
        </Link>
      )}
    </>
  );
}
