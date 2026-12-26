import { copyFileSync, existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";
import type { AnswerKey, RunAttempt } from "./answer-key.js";

/** Where the Eval Set lives: evals/cases/<owner>/<repo>/<runId>-<attempt>/ */
export const CASES_DIR = new URL("../cases/", import.meta.url);

/** The collector's and the MCP server's cache: <repo>/.cache/github/ */
export const CACHE_DIR = new URL("../../.cache/github/", import.meta.url);

/**
 * Mirrors cacheFileName() in packages/mcp-github-actions/src/github.ts (and cache_path in
 * scripts/collect-failures.sh). Snapshot files keep cache names, so the MCP server can read
 * a snapshot directory exactly as it reads its cache (ADR 0003).
 */
export function cacheFileName(path: string, extension: string): string {
  return `${path.replaceAll(/[^a-zA-Z0-9]+/g, "_").replace(/^_/, "")}.${extension}`;
}

/** The API paths the MCP tools GET for one Run Attempt. Keep in step with jobs.ts and job-log.ts. */
export function jobsPath({ owner, repo, runId, attempt }: RunAttempt): string {
  return `/repos/${owner}/${repo}/actions/runs/${String(runId)}/attempts/${String(attempt)}/jobs?per_page=100`;
}
export function jobLogPath({ owner, repo }: RunAttempt, jobId: number): string {
  return `/repos/${owner}/${repo}/actions/jobs/${String(jobId)}/logs`;
}

export function caseDir({ owner, repo, runId, attempt }: RunAttempt, root = CASES_DIR): URL {
  return new URL(`${owner}/${repo}/${String(runId)}-${String(attempt)}/`, root);
}

/** The files of one Eval Case. evidence/ is what the MCP server is pointed at. */
export function caseFiles(dir: URL): { answerKey: URL; evidence: URL } {
  return { answerKey: new URL("answer-key.json", dir), evidence: new URL("evidence/", dir) };
}

const JobListSchema = z.object({
  jobs: z.array(z.object({ id: z.number(), name: z.string(), conclusion: z.string().nullable() })),
});

export interface FailedJob {
  id: number;
  name: string;
}

/** The jobs that failed in a Run Attempt, read from a cache or evidence directory. */
export function readFailedJobs(runAttempt: RunAttempt, dir: URL): FailedJob[] {
  const file = new URL(cacheFileName(jobsPath(runAttempt), "json"), dir);
  if (!existsSync(file)) {
    throw new Error(
      `No jobs list for this Run Attempt in ${dir.pathname} (expected ${file.pathname})`,
    );
  }
  const { jobs } = JobListSchema.parse(JSON.parse(readFileSync(file, "utf8")));
  return jobs.filter((job) => job.conclusion === "failure").map(({ id, name }) => ({ id, name }));
}

/** The evidence file names one Run Attempt needs: its jobs list and every failed job's log. */
export function evidenceFileNames(
  runAttempt: RunAttempt,
  failedJobs: readonly FailedJob[],
): string[] {
  return [
    cacheFileName(jobsPath(runAttempt), "json"),
    ...failedJobs.map((job) => cacheFileName(jobLogPath(runAttempt, job.id), "log")),
  ];
}

export interface CreatedCase {
  dir: URL;
  failedJobs: FailedJob[];
}

/**
 * Freezes one Run Attempt from the cache into a new Eval Case: copies its raw evidence and
 * writes an Answer Key with no Labels yet, for a human to fill in. Refuses to overwrite a
 * case, because its Labels are hand-made. Playwright report zips aren't copied: no MCP tool
 * reads them yet, and they are megabytes each.
 */
export function createCase(
  runAttempt: RunAttempt,
  source: AnswerKey["source"],
  { cacheDir = CACHE_DIR, casesDir = CASES_DIR }: { cacheDir?: URL; casesDir?: URL } = {},
): CreatedCase {
  const dir = caseDir(runAttempt, casesDir);
  const { answerKey, evidence } = caseFiles(dir);
  if (existsSync(dir)) {
    throw new Error(`Eval Case already exists: ${dir.pathname}`);
  }

  const failedJobs = readFailedJobs(runAttempt, cacheDir);
  if (failedJobs.length === 0) {
    throw new Error("This Run Attempt has no failed jobs, so it has no Failures to label");
  }
  const names = evidenceFileNames(runAttempt, failedJobs);
  const missing = names.filter((name) => !existsSync(new URL(name, cacheDir)));
  if (missing.length > 0) {
    throw new Error(
      `Not in the cache yet, run scripts/collect-failures.sh:\n  ${missing.join("\n  ")}`,
    );
  }

  mkdirSync(evidence, { recursive: true });
  for (const name of names) {
    copyFileSync(new URL(name, cacheDir), new URL(name, evidence));
  }
  const key: AnswerKey = { runAttempt, source, labels: [], excluded: [] };
  writeFileSync(answerKey, `${JSON.stringify(key, null, 2)}\n`);
  return { dir, failedJobs };
}
