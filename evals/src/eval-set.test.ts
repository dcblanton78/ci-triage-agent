import { existsSync, readdirSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readAnswerKey } from "./answer-key.js";
import { CASES_DIR, caseDir, caseFiles, evidenceFileNames, readFailedJobs } from "./eval-case.js";

/** Every committed Eval Case: evals/cases/<owner>/<repo>/<runId>-<attempt>/answer-key.json */
const answerKeys = existsSync(CASES_DIR)
  ? readdirSync(CASES_DIR, { recursive: true, encoding: "utf8" })
      .filter((path) => path.endsWith("answer-key.json"))
      .sort()
  : [];

if (answerKeys.length === 0) {
  it.todo("has no Eval Cases yet: create one with `pnpm --filter @ci-triage/evals new-case`");
}

describe.each(answerKeys)("Eval Case %s", (path) => {
  const file = new URL(path, CASES_DIR);

  it("has a valid Answer Key stored where its Run Attempt says", () => {
    const key = readAnswerKey(file);
    expect(new URL("answer-key.json", caseDir(key.runAttempt)).href).toBe(file.href);
  });

  it("has a Label or an exclusion for at least one Failure", () => {
    const { labels, excluded } = readAnswerKey(file);
    expect(labels.length + excluded.length).toBeGreaterThan(0);
  });

  it("has the jobs list and every failed job's log in its Evidence", () => {
    const { runAttempt } = readAnswerKey(file);
    const { evidence } = caseFiles(caseDir(runAttempt));
    const names = evidenceFileNames(runAttempt, readFailedJobs(runAttempt, evidence));
    expect(names.filter((name) => !existsSync(new URL(name, evidence)))).toEqual([]);
  });

  it("labels every Job Failure by the name of a job that failed", () => {
    const { runAttempt, labels, excluded } = readAnswerKey(file);
    const failedJobNames = readFailedJobs(runAttempt, caseFiles(caseDir(runAttempt)).evidence).map(
      (job) => job.name,
    );
    const jobKeys = [...labels, ...excluded].filter((f) => f.kind === "job").map((f) => f.failure);
    expect(jobKeys.filter((name) => !failedJobNames.includes(name))).toEqual([]);
  });
});
