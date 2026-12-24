import Link from "next/link";
// Checks the question bank during the build. Task 1.8 will use the questions.
import "@/lib/questions";

export default function HomePage() {
  return (
    <>
      <h1 className="text-4xl font-bold tracking-tight text-balance">
        Practice for your frontend interview
      </h1>
      <p className="mt-4 text-lg text-stone-600">
        Interview questions are coming soon. For now, you can send a message to
        the AI and see how it replies.
      </p>
      <Link
        href="/chat"
        className="mt-8 inline-block rounded-lg bg-teal-700 px-5 py-3 font-medium text-white transition-colors hover:bg-teal-800"
      >
        Try the chat
      </Link>
    </>
  );
}
