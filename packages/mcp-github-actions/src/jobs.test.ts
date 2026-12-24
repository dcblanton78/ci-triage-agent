import { expect, it } from "vitest";
import type { GetOptions, GitHubClient } from "./github.js";
import { getFailedJobs } from "./jobs.js";
import { textOf, unexpectedGetText } from "./test-utils.js";

const args = { owner: "octo", repo: "repo", run_id: 42, attempt: 2 };

function fakeGitHub(body: unknown) {
  const calls: { path: string; options: GetOptions }[] = [];
  const github: GitHubClient = {
    getText: unexpectedGetText,
    getJson: (path, schema, options) => {
      calls.push({ path, options });
      return Promise.resolve(schema.parse(body));
    },
  };
  return { github, calls };
}

const jobs = [
  {
    id: 1,
    name: "build",
    conclusion: "failure",
    html_url: "https://example.test/1",
    steps: [
      { number: 1, name: "Build", conclusion: "success" },
      { number: 2, name: "Test", conclusion: "failure" },
    ],
  },
  { id: 2, name: "lint", conclusion: "success", html_url: "https://example.test/2", steps: [] },
  { id: 3, name: "pending", conclusion: null, html_url: "https://example.test/3", steps: [] },
  { id: 4, name: "no steps", conclusion: "failure", html_url: "https://example.test/4" },
];

it("requests the attempt with caching and returns only failures", async () => {
  const { github, calls } = fakeGitHub({ total_count: 4, jobs });
  const result = await getFailedJobs(github, args);
  expect(calls).toEqual([
    {
      path: "/repos/octo/repo/actions/runs/42/attempts/2/jobs?per_page=100",
      options: { cache: true },
    },
  ]);
  expect(result.isError).toBeUndefined();
  expect(JSON.parse(textOf(result))).toEqual({
    totalJobs: 4,
    failedJobs: [
      { jobId: 1, name: "build", url: "https://example.test/1", failedSteps: ["Test"] },
      { jobId: 4, name: "no steps", url: "https://example.test/4", failedSteps: [] },
    ],
  });
});

it("returns an empty list when no jobs failed", async () => {
  const { github } = fakeGitHub({ total_count: 1, jobs: [jobs[1]] });
  const result = await getFailedJobs(github, args);
  expect(JSON.parse(textOf(result))).toEqual({ totalJobs: 1, failedJobs: [] });
});

it("returns a tool error when GitHub fails", async () => {
  const github: GitHubClient = {
    getJson: () => Promise.reject(new Error("offline")),
    getText: unexpectedGetText,
  };
  const result = await getFailedJobs(github, args);
  expect(result.isError).toBe(true);
  expect(textOf(result)).toContain("offline");
});

it("returns a tool error for an invalid GitHub response", async () => {
  const { github } = fakeGitHub({ total_count: 1, jobs: [{ id: "bad" }] });
  const result = await getFailedJobs(github, args);
  expect(result.isError).toBe(true);
  expect(textOf(result)).toContain("Could not get the run's jobs");
});
