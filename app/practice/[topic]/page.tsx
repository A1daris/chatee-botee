import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { z } from "zod";
import { PracticeChat } from "@/components/practice-chat";
import { questions } from "@/lib/questions";
import { restoreChat } from "@/lib/restore-chat";
import { topicSchema, type Topic } from "@/lib/schemas/question";
import { readSession } from "@/lib/sessions";
import { topicNames } from "@/lib/topics";
import { readVisitorId } from "@/lib/visitor";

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
  const query = await searchParams;
  const saved =
    query.session === undefined
      ? undefined
      : await loadSession(query.session, topic.data);
  const questionId = saved ? saved.session.questionId : query.question;
  const foundIndex = topicQuestions.findIndex((q) => q.id === questionId);
  // Without a session, an id that is missing or not in this topic starts with
  // the first question. A saved question can have left the bank.
  const index = saved ? foundIndex : Math.max(foundIndex, 0);
  const question = topicQuestions[index];
  if (!question && !saved) notFound();

  // After a question that left the bank, this is the first one.
  const next = topicQuestions[(index + 1) % topicQuestions.length];

  return (
    // The page itself scrolls, so the browser can handle the on-screen
    // keyboard. The minimum height keeps the form at the bottom of the screen.
    <div className="flex min-h-[calc(100dvh-3.5rem)] flex-col">
      {/* The key starts a new chat when the question or the session changes. */}
      <PracticeChat
        key={saved?.sessionId ?? question?.id}
        questionId={saved?.session.questionId ?? question?.id ?? ""}
        savedChat={
          saved && {
            sessionId: saved.sessionId,
            ...restoreChat(saved.session, question !== undefined),
          }
        }
        isReadOnly={!question}
        heading={
          <div className="min-w-0">
            <h1 className="text-sm font-semibold sm:text-base">
              {topicNames[topic.data]}
            </h1>
            {question && (
              <p className="text-xs text-slate-600 sm:text-sm">
                <span className="sr-only">Question </span>
                {index + 1} of {topicQuestions.length} ·{" "}
                <span className="capitalize">{question.level}</span>
              </p>
            )}
          </div>
        }
        nextLink={
          next &&
          next.id !== question?.id && (
            <Link
              href={`/practice/${topic.data}?question=${encodeURIComponent(next.id)}`}
              className="shrink-0 rounded-full border border-slate-300 bg-white px-3 py-2 text-sm font-medium transition-colors hover:bg-slate-100 sm:px-4"
            >
              Next
              {/* On phones, the topic bar has no space for the full text. */}
              <span className="sr-only sm:not-sr-only"> question</span>
            </Link>
          )
        }
      >
        <section
          aria-labelledby="question"
          className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xs"
        >
          <h2
            id="question"
            className="text-sm leading-relaxed font-medium sm:text-base"
          >
            {question?.text ?? "This question is no longer available."}
          </h2>
          {question?.code && (
            // tabIndex lets keyboard users scroll wide code.
            <pre
              role="region"
              aria-label="Code for the question"
              tabIndex={0}
              className="mt-3 overflow-x-auto rounded-xl border border-slate-200 bg-slate-50 p-3 font-mono text-xs leading-relaxed sm:text-sm"
            >
              <code>{question.code}</code>
            </pre>
          )}
        </section>
      </PracticeChat>
    </div>
  );
}

async function loadSession(idFromUrl: string | string[], topic: Topic) {
  const sessionId = z.uuid().safeParse(idFromUrl).data;
  const visitorId = await readVisitorId();
  if (!sessionId || !visitorId) notFound();

  const session = await readSession(visitorId, sessionId);
  // Shows error.tsx. A 404 would tell the user that the chat is gone.
  if (session === "unavailable") throw new Error("The database is down");
  if (session === "missing" || session.topic !== topic) notFound();
  return { sessionId, session };
}
