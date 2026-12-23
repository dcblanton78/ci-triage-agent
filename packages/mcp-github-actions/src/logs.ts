// Every GitHub Actions log line starts with a timestamp like "2026-12-10T05:52:37.8787671Z ".
const TIMESTAMP = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d+Z /;

// Playwright's first line of output: "Running 286 tests using 3 workers" (or "1 test").
const PLAYWRIGHT_START = /^Running \d+ tests? using/;

// How much to keep when the job failed before any tests ran.
const LINES_BEFORE_FAILURE = 30;

/**
 * Cuts a GitHub Actions job log down to the part worth sending to Claude:
 * the Playwright output if the tests ran, otherwise the lines just before the
 * job failed. Never longer than maxChars, and says so when it cuts.
 */
export function extractLogExcerpt(log: string, maxChars = 20_000): string {
  // Rule 1: strip the timestamps. GitHub starts the file with an invisible
  // byte-order mark (U+FEFF), which would stop the regex matching line 1, so drop it first.
  const lines = log
    .replace(/^\uFEFF/, "")
    .split("\n")
    .map((line) => line.replace(TIMESTAMP, ""));

  // Rule 2: the excerpt ends at the first "##[error]" line, where GitHub marks the
  // failed step. Everything after it is cleanup. No such line: keep to the end.
  const errorIndex = lines.findIndex((line) => line.startsWith("##[error]"));
  const end = errorIndex === -1 ? lines.length : errorIndex;

  // Rule 3: start at Playwright's output if the tests ran. Search only before the end,
  // so a Playwright run in a later step can't give a start after the end.
  // No tests ran: keep the last lines before the failure, which name the cause.
  const playwrightIndex = lines.slice(0, end).findIndex((line) => PLAYWRIGHT_START.test(line));
  const start = playwrightIndex === -1 ? Math.max(0, end - LINES_BEFORE_FAILURE) : playwrightIndex;
  const excerpt = lines.slice(start, end).join("\n");

  // Rule 4: cut anything over maxChars, and say how much was cut so Claude knows it
  // isn't seeing everything.
  if (excerpt.length <= maxChars) {
    return excerpt;
  }
  const cut = excerpt.length - maxChars;
  return `${excerpt.slice(0, maxChars)}\n[truncated: ${String(cut)} more characters]`;
}
