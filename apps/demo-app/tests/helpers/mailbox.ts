import type { APIRequestContext } from "@playwright/test";

/**
 * Mailpit catches the app's outgoing email in CI and exposes it over HTTP on port 8025.
 * PLANTED environment failure: nothing in this repo starts Mailpit, so every call here gets
 * ECONNREFUSED. The app and the test are both fine; the infrastructure is missing.
 */
const MAILPIT_URL = "http://127.0.0.1:8025";

/** Returns how many emails Mailpit has received for this address. */
export async function countEmailsTo(request: APIRequestContext, address: string): Promise<number> {
  const response = await request.get(`${MAILPIT_URL}/api/v1/search`, {
    params: { query: `to:${address}` },
  });
  const body: unknown = await response.json();
  if (
    typeof body !== "object" ||
    body === null ||
    !("messages_count" in body) ||
    typeof body.messages_count !== "number"
  ) {
    throw new Error("Unexpected response from Mailpit");
  }
  return body.messages_count;
}
