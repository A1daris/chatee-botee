"use client";

import { Fragment, type ReactNode } from "react";
import { useRouter } from "next/navigation";

/**
 * Next.js keeps the state of a page after the user leaves it. With this, a link
 * to the page starts with a new state, and only Back and Forward keep the old
 * one.
 */
export function ResetOnVisit({ children }: { children: ReactNode }) {
  const { bfcacheId } = useRouter();
  return <Fragment key={bfcacheId}>{children}</Fragment>;
}
