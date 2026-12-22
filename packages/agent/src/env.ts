import type { ApiKeySource } from "@anthropic-ai/claude-agent-sdk";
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

/**
 * Throws unless the SDK is paying with ANTHROPIC_API_KEY. Call it on the init message,
 * which arrives before any model call, so a wrong credential stops the run for free.
 * Inside Claude Code, CLAUDE_CODE_ENTRYPOINT makes the SDK use Claude Code's own login
 * instead of the key, and reports the source as "none".
 */
export function assertApiKeySource(source: ApiKeySource): void {
  if (source !== "ANTHROPIC_API_KEY") {
    throw new Error(
      `Expected credentials from ANTHROPIC_API_KEY, got '${source}'. ` +
        "Running inside Claude Code? Its CLAUDE_CODE_ENTRYPOINT variable makes the SDK use its own login. " +
        "Run from a plain terminal instead.",
    );
  }
}

/** Loads .env from the repo root (if present), then checks required variables. */
export function loadEnv(): void {
  config({ path: ENV_FILE, quiet: true });
  assertRequiredEnv(process.env);
}
