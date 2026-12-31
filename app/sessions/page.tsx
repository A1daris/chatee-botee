import type { Metadata } from "next";
import { SessionList } from "@/components/session-list";

export const metadata: Metadata = { title: "Your sessions" };

export default function SessionsPage() {
  return (
    <div className="py-8 sm:py-12">
      <h1 className="text-3xl font-semibold tracking-tight">Your sessions</h1>
      <p className="mt-2 text-slate-600">
        Your last 50 chats. Each one is saved for 90 days after its last
        message.
      </p>
      <SessionList />
    </div>
  );
}
