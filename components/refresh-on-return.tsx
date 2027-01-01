"use client";

import { useEffect, useRef } from "react";
import { usePathname, useRouter } from "next/navigation";

/**
 * Next.js keeps a page after the user leaves it, and Back shows it unchanged.
 * This loads its data from the server again.
 */
export function RefreshOnReturn() {
  const router = useRouter();
  const pathname = usePathname();
  const hasLeftRef = useRef(false);
  useEffect(() => {
    if (hasLeftRef.current) router.refresh();
    hasLeftRef.current = false;
    return () => {
      // In development, React also runs this on a page that stays open.
      hasLeftRef.current = window.location.pathname !== pathname;
    };
  }, [router, pathname]);
  return null;
}
