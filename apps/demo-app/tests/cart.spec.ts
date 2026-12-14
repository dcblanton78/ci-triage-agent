import { expect, test } from "@playwright/test";

test.describe("Cart", () => {
  test.beforeEach(async ({ page }) => {
    await page.goto("/cart.html");
    await page.getByRole("button", { name: "Add Desk lamp to cart" }).click();
  });

  test("adds an item and shows it in the cart", async ({ page }) => {
    await expect(page.getByRole("list", { name: "Cart" }).getByRole("listitem")).toHaveText([
      "Desk lamp",
    ]);
    await expect(page.getByRole("status", { name: "Order total" })).toHaveText("$50.00");
  });

  // PLANTED product-bug: the app applies the discount twice ($40.50). The test is correct.
  test("applies a percentage promo code to the order total", async ({ page }) => {
    await page.getByRole("textbox", { name: "Promo code" }).fill("SAVE10");
    await page.getByRole("button", { name: "Apply" }).click();

    await expect(page.getByRole("status", { name: "Order total" })).toHaveText("$45.00");
  });
});
