import { byId, formatCents } from "./dom";

interface Product {
  name: string;
  priceCents: number;
}

/** Promo codes and the percentage they take off. */
const PROMO_CODES: Readonly<Record<string, number>> = { SAVE10: 10 };

const DESK_LAMP: Product = { name: "Desk lamp", priceCents: 5000 };

const cart: Product[] = [];
let discountPercent = 0;

function subtotalCents(): number {
  return cart.reduce((sum, product) => sum + product.priceCents, 0);
}

function applyDiscount(cents: number, percent: number): number {
  return Math.round((cents * (100 - percent)) / 100);
}

function totalCents(): number {
  const discounted = applyDiscount(subtotalCents(), discountPercent);
  // PLANTED product-bug: the discount is applied a second time, so 10% off $50.00
  // comes out as $40.50 instead of $45.00.
  return applyDiscount(discounted, discountPercent);
}

function render(): void {
  const list = byId("cart-items", HTMLUListElement);
  list.replaceChildren(
    ...cart.map((product) => {
      const item = document.createElement("li");
      item.textContent = product.name;
      return item;
    }),
  );
  byId("order-total", HTMLOutputElement).value = formatCents(totalCents());
}

byId("add-desk-lamp", HTMLButtonElement).addEventListener("click", () => {
  cart.push(DESK_LAMP);
  render();
});

byId("promo-form", HTMLFormElement).addEventListener("submit", (event) => {
  event.preventDefault();
  const code = byId("promo-code", HTMLInputElement).value.trim().toUpperCase();
  const percent = PROMO_CODES[code];
  const message = byId("promo-message", HTMLParagraphElement);
  if (percent === undefined) {
    message.textContent = `${code} isn't a valid promo code`;
    return;
  }
  discountPercent = percent;
  message.textContent = `${code} applied: ${String(percent)}% off`;
  render();
});

render();
