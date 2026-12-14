import { byId } from "./dom";

const list = byId("search-results", HTMLUListElement);
const empty = byId("search-empty", HTMLParagraphElement);

function isSearchResponse(value: unknown): value is { results: string[] } {
  return (
    typeof value === "object" &&
    value !== null &&
    "results" in value &&
    Array.isArray(value.results) &&
    value.results.every((item) => typeof item === "string")
  );
}

async function search(query: string): Promise<void> {
  list.replaceChildren();
  empty.hidden = true;

  const response = await fetch(`/api/search?q=${encodeURIComponent(query)}`);
  const body: unknown = await response.json();
  if (!isSearchResponse(body)) {
    throw new Error("Unexpected search response");
  }

  list.replaceChildren(
    ...body.results.map((name) => {
      const item = document.createElement("li");
      item.textContent = name;
      return item;
    }),
  );
  empty.textContent = `No products match “${query}”`;
  empty.hidden = body.results.length > 0;
}

byId("search-form", HTMLFormElement).addEventListener("submit", (event) => {
  event.preventDefault();
  void search(byId("query", HTMLInputElement).value.trim());
});
