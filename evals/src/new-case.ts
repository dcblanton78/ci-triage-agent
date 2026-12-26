import { parseArgs } from "node:util";
import { RunAttemptSchema } from "./answer-key.js";
import { createCase } from "./eval-case.js";

const USAGE = `Usage: pnpm --filter @ci-triage/evals new-case --repo <owner/name> --run <id> [--attempt <n>] [--planted]

Freezes one cached Run Attempt into evals/cases/ as a new Eval Case, with an empty Answer Key to label.`;

function main(): void {
  const { values } = parseArgs({
    options: {
      repo: { type: "string" },
      run: { type: "string" },
      attempt: { type: "string", default: "1" },
      planted: { type: "boolean", default: false },
    },
  });
  const [owner, repo] = (values.repo ?? "").split("/");
  const parsed = RunAttemptSchema.safeParse({
    owner,
    repo,
    runId: Number(values.run),
    attempt: Number(values.attempt),
  });
  if (!parsed.success) {
    console.error(USAGE);
    process.exit(2);
  }

  const { dir, failedJobs } = createCase(parsed.data, values.planted ? "planted" : "real");
  console.log(`Created ${dir.pathname}`);
  console.log("Failed jobs, whose logs are in evidence/:");
  for (const job of failedJobs) {
    console.log(`  ${String(job.id)}  ${job.name}`);
  }
  console.log("Now add a Label or an exclusion to answer-key.json for every Failure.");
}

try {
  main();
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exit(1);
}
