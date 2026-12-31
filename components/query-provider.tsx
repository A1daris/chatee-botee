"use client";

import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

let browserClient: QueryClient | undefined;

/**
 * One client for the whole browser tab, so the cache survives when the user
 * leaves the page and comes back. On the server, each render gets its own one,
 * so visitors never share a cache.
 */
function getQueryClient() {
  if (typeof window === "undefined") return new QueryClient();
  browserClient ??= new QueryClient({
    defaultOptions: {
      queries: {
        // A chat can take longer than the default of 5 minutes.
        gcTime: 60 * 60 * 1000,
        // By default, the error shows only after 3 more tries. The user has a
        // Retry button.
        retry: false,
        // By default, a request waits without an error while offline.
        networkMode: "always",
      },
      mutations: { networkMode: "always" },
    },
  });
  return browserClient;
}

export function QueryProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={getQueryClient()}>
      {children}
    </QueryClientProvider>
  );
}
