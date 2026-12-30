import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import icon from "./icon.svg";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "ChateeBotee: frontend interview practice",
    template: "%s | ChateeBotee",
  },
  description:
    "Answer senior frontend interview questions. An AI interviewer tells you what is missing and scores your answer.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html lang="en">
      <body className="min-h-dvh bg-slate-50 text-slate-900 antialiased">
        <header className="h-14 border-b border-slate-200 bg-white">
          <div className="mx-auto flex h-full max-w-3xl items-center px-4">
            <Link
              href="/"
              className="flex items-center gap-2 font-semibold tracking-tight"
            >
              <Image src={icon} alt="" className="size-7" />
              ChateeBotee
            </Link>
          </div>
        </header>
        <main className="mx-auto max-w-3xl px-4">{children}</main>
      </body>
    </html>
  );
}
