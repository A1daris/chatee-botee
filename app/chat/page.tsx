import { ChatForm } from "@/components/chat-form";

export default function ChatPage() {
  return (
    <>
      <h1 className="text-3xl font-bold tracking-tight">Chat</h1>
      <p className="mt-2 mb-6 text-stone-600">
        One message, one reply. The AI doesn&apos;t remember earlier messages.
      </p>
      <ChatForm />
    </>
  );
}
