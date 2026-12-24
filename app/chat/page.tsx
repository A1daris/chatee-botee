import { notFound } from "next/navigation";
import { ChatForm } from "@/components/chat-form";
import { questions } from "@/lib/questions";

export default function ChatPage() {
  // The API needs a question. Task 1.13 moves the chat to the practice page.
  const question = questions[0];
  if (!question) notFound();

  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Chat</h1>
      <p className="mt-2 mb-6 text-stone-600">
        Your message is an answer to this question: {question.text}
      </p>
      <ChatForm questionId={question.id} />
    </>
  );
}
