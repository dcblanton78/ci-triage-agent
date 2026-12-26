import { existsSync, readFileSync, readdirSync } from "node:fs";
import { failureKey, scoreTriage } from "@ci-triage/agent/score";
import { describe, expect, it } from "vitest";
import { readAnswerKey } from "./answer-key.js";
import {
  CASES_DIR,
  caseDir,
  caseFiles,
  cacheFileName,
  evidenceFileNames,
  jobLogPath,
  readFailedJobs,
} from "./eval-case.js";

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

  it("names every Test Failure exactly as its job log does, without :line:col", () => {
    const { runAttempt, labels, excluded } = readAnswerKey(file);
    const { evidence } = caseFiles(caseDir(runAttempt));
    const logs = readFailedJobs(runAttempt, evidence)
      .map((job) =>
        readFileSync(
          new URL(cacheFileName(jobLogPath(runAttempt, job.id), "log"), evidence),
          "utf8",
        ),
      )
      .join("\n");
    const inLogs = failureKey(logs.replaceAll(/:\d+:\d+ ›/g, " ›"));
    const tests = [...labels, ...excluded].filter((f) => f.kind === "test").map((f) => f.failure);
    expect(tests.filter((name) => !inLogs.includes(name))).toEqual([]);
  });

  it("is scored 100% by a triage that answers every Label correctly", () => {
    const key = readAnswerKey(file);
    const triage = {
      failures: key.labels.map(({ failure, category }) => ({
        test: failure,
        category,
        reason: "",
        issueDraft: "",
      })),
    };
    expect(scoreTriage(triage, key)).toMatchObject({
      correct: key.labels.length,
      total: key.labels.length,
      invented: [],
    });
  });
});
