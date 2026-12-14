import { expect, test } from "@playwright/test";
import { countEmailsTo } from "../helpers/mailbox";

test.describe("Password reset", () => {
  // PLANTED environment: fails in the Mailpit helper with ECONNREFUSED (see helpers/mailbox.ts).
  test("sends a reset link by email", async ({ page, request }) => {
    const email = "sam@example.com";

    await page.goto("/reset.html");
    await page.getByRole("textbox", { name: "Email" }).fill(email);
    await page.getByRole("button", { name: "Send reset link" }).click();
    await expect(page.getByRole("status")).toHaveText("Check your email for a reset link");

    expect(await countEmailsTo(request, email)).toBe(1);
  });
});
