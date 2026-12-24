"use client";

import { useState } from "react";
import { z } from "zod";
import type { ChatRequest } from "@/lib/schemas/chat";
import { errorResponseSchema } from "@/lib/schemas/error";

type Status =
  | { type: "idle" }
  | { type: "loading" }
  | { type: "reply"; text: string }
  | { type: "error"; text: string };

export function ChatForm({ questionId }: { questionId: string }) {
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState<Status>({ type: "idle" });

  const isLoading = status.type === "loading";

  async function send() {
    setStatus({ type: "loading" });
    setStatus(
      await requestReply({
        questionId,
        messages: [
          { id: "1", role: "user", parts: [{ type: "text", text: message }] },
        ],
      }),
    );
  }

  return (
    <>
      <form
        className="rounded-xl border border-stone-200 bg-white p-4 shadow-sm"
        onSubmit={(event) => {
          event.preventDefault();
          void send();
        }}
      >
        <label htmlFor="message" className="text-sm font-medium">
          Your message
        </label>
        <textarea
          id="message"
          className="mt-2 block w-full resize-y rounded-lg border border-stone-400 p-3 focus:border-teal-700 focus:outline-2 focus:outline-teal-700"
          rows={4}
          maxLength={4000}
          value={message}
          onChange={(event) => setMessage(event.target.value)}
        />
        <div className="mt-3 flex justify-end">
          <button
            type="submit"
            className="rounded-lg bg-teal-700 px-5 py-2 font-medium text-white transition-colors hover:bg-teal-800 disabled:bg-stone-200 disabled:text-stone-500"
            disabled={isLoading || message.trim() === ""}
          >
            Send
          </button>
        </div>
      </form>
      <div className="mt-6" aria-live="polite">
        {isLoading && (
          <p className="animate-pulse text-stone-600 motion-reduce:animate-none">
            Waiting for a reply…
          </p>
        )}
        {status.type === "reply" && (
          <div className="rounded-xl border border-teal-200 bg-teal-50 p-4">
            <h2 className="text-sm font-medium text-teal-800">Reply</h2>
            <p className="mt-1 leading-relaxed wrap-anywhere whitespace-pre-wrap">
              {status.text}
            </p>
          </div>
        )}
        {status.type === "error" && (
          <p className="rounded-xl border border-red-200 bg-red-50 p-4 text-red-800">
            {status.text}
          </p>
        )}
      </div>
    </>
  );
}

async function requestReply(body: ChatRequest): Promise<Status> {
  let response: Response;
  try {
    response = await fetch("/api/chat", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
  } catch {
    return {
      type: "error",
      text: "No connection. Check your internet and send again.",
    };
  }

  if (response.ok) {
    const text = readReply(await response.text());
    return text
      ? { type: "reply", text }
      : { type: "error", text: "Something went wrong. Try again." };
  }

  const data: unknown = await response.json().catch(() => null);

  const failure = errorResponseSchema.safeParse(data);
  return {
    type: "error",
    text: failure.success
      ? failure.data.error.message
      : "Something went wrong. Try again.",
  };
}

const textDeltaSchema = z.object({
  type: z.literal("text-delta"),
  delta: z.string(),
});

// Waits for the whole stream. Task 1.13 replaces this form with useChat.
function readReply(events: string) {
  return events
    .split("\n")
    .filter((line) => line.startsWith("data: {"))
    .map((line) => textDeltaSchema.safeParse(JSON.parse(line.slice(6))))
    .map((chunk) => (chunk.success ? chunk.data.delta : ""))
    .join("");
}
