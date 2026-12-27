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
    // The page fills the screen under the header, and only the chat scrolls.
    // On very short screens the minimum height makes the page scroll instead.
    <div className="flex h-[calc(100dvh-3.5rem)] min-h-120 flex-col py-3 sm:py-4">
      <section
        aria-labelledby="question"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <h1 className="font-semibold">{topicNames[topic.data]}</h1>
            <p className="text-sm text-slate-600">
              Question {index + 1} of {topicQuestions.length} ·{" "}
              <span className="capitalize">{question.level}</span>
            </p>
          </div>
          {next && next.id !== question.id && (
            <Link
              href={`/practice/${topic.data}?question=${encodeURIComponent(next.id)}`}
              className="shrink-0 rounded-full border border-slate-300 px-4 py-2 text-sm font-medium transition-colors hover:bg-slate-100"
            >
              Next question
            </Link>
          )}
        </div>
        <h2
          id="question"
          className="mt-2 text-sm leading-relaxed font-medium sm:text-base"
        >
          {question.text}
        </h2>
        {question.code && (
          // tabIndex lets keyboard users scroll long code.
          <pre
            role="region"
            aria-label="Code for the question"
            tabIndex={0}
            className="mt-3 max-h-44 overflow-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed sm:text-sm"
          >
            <code>{question.code}</code>
          </pre>
        )}
      </section>
      {/* The key starts a new chat when the question changes. */}
      <PracticeChat key={question.id} questionId={question.id} />
      <p className="mt-2 text-center text-xs text-slate-600">
        Your answers are sent to Google&apos;s Gemini API. Google can use them
        to improve its products. Don&apos;t enter personal data.
      </p>
    </div>
  );
}
