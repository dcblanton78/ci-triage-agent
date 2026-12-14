import { byId } from "./dom";

const status = byId("reset-status", HTMLParagraphElement);

async function requestReset(email: string): Promise<void> {
  const response = await fetch("/api/password-reset", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email }),
  });
  status.textContent = response.ok
    ? "Check your email for a reset link"
    : "Something went wrong. Please try again.";
}

byId("reset-form", HTMLFormElement).addEventListener("submit", (event) => {
  event.preventDefault();
  void requestReset(byId("email", HTMLInputElement).value.trim());
});
