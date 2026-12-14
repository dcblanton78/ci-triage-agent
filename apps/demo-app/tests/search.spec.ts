import { expect, test } from "@playwright/test";

test.describe("Product search", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/search.html");
  });

  // PLANTED flaky: the search API takes 100–2000 ms, but this assertion only waits 1000 ms.
  // It fails on a slow response and usually passes on retry. The fix is to drop the short timeout.
  test("filters products by keyword", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Search products" }).fill("lamp");
    await page.getByRole("button", { name: "Search" }).click();

    await expect(
      page.getByRole("list", { name: "Search results" }).getByRole("listitem"),
    ).toHaveCount(3, { timeout: 1000 });
  });

  test("shows an empty state when nothing matches", async ({ page }) => {
    await page.getByRole("searchbox", { name: "Search products" }).fill("zzz");
    await page.getByRole("button", { name: "Search" }).click();

    await expect(page.getByText("No products match “zzz”")).toBeVisible();
  });
});
