import type { NextConfig } from "next";

const isDev = process.env.NODE_ENV === "development";
// Vercel adds its comment toolbar to preview deployments.
const isPreview = process.env.VERCEL_ENV === "preview";

// The home page is static, so it can't have a nonce for each request. Next.js
// adds inline scripts to every page, and they need 'unsafe-inline'.
const contentSecurityPolicy = [
  "default-src 'self'",
  // React uses eval in development only.
  `script-src 'self' 'unsafe-inline'${isDev ? " 'unsafe-eval'" : ""}${isPreview ? " https://vercel.live" : ""}`,
  `style-src 'self' 'unsafe-inline'${isPreview ? " https://vercel.live" : ""}`,
  ...(isPreview
    ? [
        "connect-src 'self' https://vercel.live wss://ws-us3.pusher.com",
        "img-src 'self' https://vercel.live https://vercel.com data: blob:",
        "font-src 'self' https://vercel.live https://assets.vercel.com",
        "frame-src https://vercel.live",
      ]
    : []),
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'none'",
].join("; ");

const nextConfig: NextConfig = {
  // Pages are static, except the parts inside <Suspense> that need the request.
  cacheComponents: true,
  // Links prefetch only the static parts.
  partialPrefetching: true,
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
      },
    },
  },
  // Vercel already sends Strict-Transport-Security.
  headers: async () => [
    {
      source: "/(.*)",
      headers: [
        { key: "Content-Security-Policy", value: contentSecurityPolicy },
        { key: "X-Content-Type-Options", value: "nosniff" },
        // For old browsers that don't know frame-ancestors.
        { key: "X-Frame-Options", value: "DENY" },
        { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        {
          key: "Permissions-Policy",
          value: "camera=(), microphone=(), geolocation=()",
        },
      ],
    },
    // These pages have a visitor's data in the HTML. Without this, Vercel sends
    // the "public" of their static part.
    ...["/progress", "/practice/:topic"].map((source) => ({
      source,
      headers: [{ key: "Cache-Control", value: "private, no-store" }],
    })),
  ],
};

export default nextConfig;
