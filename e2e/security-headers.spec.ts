import { expect, test } from "@playwright/test";
import { FAKE_REPLY, getFakeQuestion } from "@/lib/ai/fake-model";

test("pages and API responses have the security headers", async ({
  request,
}) => {
  const responses = [
    await request.get("/"),
    await request.get("/practice/javascript"),
    await request.post("/api/chat", { data: {} }),
  ];
  for (const response of responses) {
    const headers = response.headers();
    expect(headers["content-security-policy"]).toContain("default-src 'self'");
    expect(headers["content-security-policy"]).toContain(
      "frame-ancestors 'none'",
    );
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["x-frame-options"]).toBe("DENY");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["permissions-policy"]).toContain("camera=()");
  }
});

test("the policy blocks nothing that the app needs", async ({ page }) => {
  const violations: string[] = [];
  await page.exposeFunction("reportViolation", (text: string) => {
    violations.push(text);
  });
  await page.addInitScript(() => {
    document.addEventListener("securitypolicyviolation", (event) => {
      const { reportViolation } = window as unknown as {
        reportViolation: (text: string) => void;
      };
      reportViolation(`${event.effectiveDirective}: ${event.blockedURI}`);
    });
  });

  await page.goto("/");
  await page.goto("/practice/javascript");
  await page.getByRole("textbox", { name: "Your answer" }).fill("My answer");
  const send = page.getByRole("button", { name: "Send" });
  await expect(send).toHaveCSS("border-radius", /[1-9]/);
  await send.click();
  await expect(page.getByText(FAKE_REPLY)).toBeVisible();
  await expect(page.getByRole("region", { name: "Score" })).toContainText(
    getFakeQuestion(0),
  );
  expect(violations).toEqual([]);
});
