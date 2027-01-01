import { expect, test } from "vitest";
import nextConfig from "@/next.config";

// Not a browser test, because `next dev` always sends its own Cache-Control.
test("no shared cache may keep a page with a visitor's data", async () => {
  const rules = (await nextConfig.headers?.()) ?? [];
  const privatePages = rules
    .filter(({ headers }) =>
      headers.some(
        ({ key, value }) =>
          key === "Cache-Control" && value === "private, no-store",
      ),
    )
    .map(({ source }) => source);
  expect(privatePages).toEqual(["/progress", "/practice/:topic"]);
});
