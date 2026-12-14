import { expect, test } from "@playwright/test";

test.describe("Profile settings", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/profile.html");
  });

  // PLANTED test-bug: name "Save" also matches "Save as draft", so the locator resolves to two
  // buttons and Playwright's strict mode refuses to click. The fix is { exact: true }.
  test("updates the display name", async ({ page }) => {
    await page.getByRole("textbox", { name: "Display name" }).fill("Clay");
    await page.getByRole("button", { name: "Save" }).click();

    await expect(page.getByRole("status")).toHaveText("Profile saved for Clay");
  });

  test("uploads an avatar image", async ({ page }) => {
    await page.getByLabel("Avatar").setInputFiles({
      name: "avatar.png",
      mimeType: "image/png",
      buffer: Buffer.from("not really a png"),
    });

    await expect(page.getByRole("status")).toHaveText("Avatar updated");
  });
});
