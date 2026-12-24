import { parseArgs } from "node:util";
import { z } from "zod";

/** What to triage: the demo app's report, or one real GitHub Actions run. */
export type Target =
  { mode: "demo" } | { mode: "ci"; owner: string; repo: string; runId: number; attempt: number };

// Owner and repo go into GitHub API paths, so allow only characters GitHub allows.
const RepoSchema = z
  .string()
  .regex(/^[\w.-]+\/[\w.-]+$/, "Expected owner/name, e.g. freeCodeCamp/freeCodeCamp");
const PositiveInt = z.coerce.number().int().positive();

export const USAGE = `Usage:
  start                                    triage the demo app's report and score it
  start --repo <owner/name> --run <id> [--attempt <n>]
                                           triage one real GitHub Actions run (attempt defaults to 1)`;

/**
 * Reads the command line. No flags means the demo; --repo and --run mean a real run.
 * Throws with the usage text on anything else, before any model call.
 */
export function parseTarget(args: string[]): Target {
  // `pnpm start -- --repo …` passes the "--" through; it isn't an option.
  const { values } = parseArgs({
    args: args[0] === "--" ? args.slice(1) : args,
    options: {
      repo: { type: "string" },
      run: { type: "string" },
      attempt: { type: "string" },
    },
    strict: true,
  });

  if (values.repo === undefined && values.run === undefined) {
    if (values.attempt !== undefined) {
      throw new Error(`--attempt needs --repo and --run.\n${USAGE}`);
    }
    return { mode: "demo" };
  }

  const repo = RepoSchema.safeParse(values.repo);
  const runId = PositiveInt.safeParse(values.run);
  const attempt = PositiveInt.safeParse(values.attempt ?? "1");
  if (!repo.success || !runId.success || !attempt.success) {
    throw new Error(`--repo needs owner/name, and --run and --attempt positive numbers.\n${USAGE}`);
  }

  const [owner = "", name = ""] = repo.data.split("/");
  return { mode: "ci", owner, repo: name, runId: runId.data, attempt: attempt.data };
}
