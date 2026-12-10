import { config } from "dotenv";

const ENV_FILE = new URL("../../../.env", import.meta.url);

/**
 * Throws if a required variable is missing or blank.
 * The error names the variable, never its value.
 */
export function assertRequiredEnv(env: NodeJS.ProcessEnv): void {
  const apiKey = env.ANTHROPIC_API_KEY;
  if (!apiKey?.trim()) {
    throw new Error(
      "ANTHROPIC_API_KEY is missing or empty. Add it to .env at the repo root, or set it in your shell.",
    );
  }
}

/** Loads .env from the repo root (if present), then checks required variables. */
export function loadEnv(): void {
  config({ path: ENV_FILE, quiet: true });
  assertRequiredEnv(process.env);
}
