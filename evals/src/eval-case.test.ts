import { mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { beforeEach, describe, expect, it } from "vitest";
import { AnswerKeySchema } from "./answer-key.js";
import { cacheFileName, caseFiles, createCase, jobLogPath, jobsPath } from "./eval-case.js";

const runAttempt = { owner: "freeCodeCamp", repo: "freeCodeCamp", runId: 48268857291, attempt: 1 };

function tempDir(): URL {
  return pathToFileURL(`${mkdtempSync(join(tmpdir(), "evals-"))}/`);
}

describe("cacheFileName", () => {
  it("names files the way the collector script and MCP server do", () => {
    expect(cacheFileName(jobsPath(runAttempt), "json")).toBe(
      "repos_freeCodeCamp_freeCodeCamp_actions_runs_48268857291_attempts_1_jobs_per_page_100.json",
    );
    expect(cacheFileName(jobLogPath(runAttempt, 42), "log")).toBe(
      "repos_freeCodeCamp_freeCodeCamp_actions_jobs_42_logs.log",
    );
  });
});

describe("createCase", () => {
  let cacheDir: URL;
  let casesDir: URL;

  function cache(name: string, content: string): void {
    writeFileSync(new URL(name, cacheDir), content);
  }

  beforeEach(() => {
    cacheDir = tempDir();
    casesDir = tempDir();
    const jobs = [
      { id: 1, name: "Lint", conclusion: "success" },
      { id: 2, name: "E2E (chromium)", conclusion: "failure" },
      { id: 3, name: "Build", conclusion: "failure" },
    ];
    cache(cacheFileName(jobsPath(runAttempt), "json"), JSON.stringify({ total_count: 3, jobs }));
    cache(cacheFileName(jobLogPath(runAttempt, 2), "log"), "e2e log");
    cache(cacheFileName(jobLogPath(runAttempt, 3), "log"), "build log");
    cache(cacheFileName(jobLogPath(runAttempt, 1), "log"), "lint log");
  });

  it("copies the jobs list and only the failed jobs' logs, byte for byte", () => {
    const { dir, failedJobs } = createCase(runAttempt, "real", { cacheDir, casesDir });

    expect(failedJobs).toEqual([
      { id: 2, name: "E2E (chromium)" },
      { id: 3, name: "Build" },
    ]);
    const { evidence } = caseFiles(dir);
    expect(readdirSync(evidence).sort()).toEqual([
      "repos_freeCodeCamp_freeCodeCamp_actions_jobs_2_logs.log",
      "repos_freeCodeCamp_freeCodeCamp_actions_jobs_3_logs.log",
      "repos_freeCodeCamp_freeCodeCamp_actions_runs_48268857291_attempts_1_jobs_per_page_100.json",
    ]);
    expect(
      readFileSync(
        new URL("repos_freeCodeCamp_freeCodeCamp_actions_jobs_2_logs.log", evidence),
        "utf8",
      ),
    ).toBe("e2e log");
  });

  it("puts the case under <owner>/<repo>/<runId>-<attempt>/ with an empty, valid Answer Key", () => {
    const { dir } = createCase(runAttempt, "real", { cacheDir, casesDir });

    expect(dir.href).toBe(new URL("freeCodeCamp/freeCodeCamp/48268857291-1/", casesDir).href);
    const key = AnswerKeySchema.parse(JSON.parse(readFileSync(caseFiles(dir).answerKey, "utf8")));
    expect(key).toEqual({ runAttempt, source: "real", labels: [], excluded: [] });
  });

  it("refuses to overwrite an existing case, because its Labels are hand-made", () => {
    createCase(runAttempt, "real", { cacheDir, casesDir });
    expect(() => createCase(runAttempt, "real", { cacheDir, casesDir })).toThrow(/already exists/);
  });

  it("names every file still missing from the cache, and creates nothing", () => {
    const attempt2 = { ...runAttempt, attempt: 2 };
    const jobs = [{ id: 9, name: "E2E", conclusion: "failure" }];
    cache(cacheFileName(jobsPath(attempt2), "json"), JSON.stringify({ jobs }));

    expect(() => createCase(attempt2, "real", { cacheDir, casesDir })).toThrow(/jobs_9_logs\.log/);
    expect(readdirSync(casesDir)).toEqual([]);
  });

  it("refuses a Run Attempt that isn't cached", () => {
    const other = { ...runAttempt, runId: 7 };
    expect(() => createCase(other, "real", { cacheDir, casesDir })).toThrow(/No jobs list/);
  });

  it("refuses a Run Attempt with no failed jobs", () => {
    const green = { ...runAttempt, runId: 8 };
    const jobs = [{ id: 1, name: "Lint", conclusion: "success" }];
    cache(cacheFileName(jobsPath(green), "json"), JSON.stringify({ jobs }));
    expect(() => createCase(green, "real", { cacheDir, casesDir })).toThrow(/no failed jobs/);
  });
});
