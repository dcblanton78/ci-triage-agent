import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it } from "vitest";
import type { GetOptions, GitHubClient } from "./github.js";
import { listWorkflowRuns } from "./runs.js";
import { textOf, unexpectedGetText } from "./test-utils.js";

/** One run as GitHub sends it, trimmed to a few of its ~80 fields plus one we don't keep. */
const GITHUB_RUN = {
  id: 49401633147,
  name: "Demo e2e",
  display_title: "Run the demo app's Playwright suite in CI",
  head_branch: "main",
  event: "push",
  run_attempt: 1,
  created_at: "2026-12-14T21:50:30Z",
  html_url: "https://github.com/dcblanton78/ci-triage-agent/actions/runs/49401633147",
  path: ".github/workflows/demo-e2e.yml",
};

/** A fake client that records each request and answers with `body`, validated by the real schema. */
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

function parse(result: CallToolResult): unknown {
  return JSON.parse(textOf(result));
}

describe("listWorkflowRuns", () => {
  it("asks for failed runs, uncached, and returns them in Claude-friendly names", async () => {
    const { github, calls } = fakeGitHub({ total_count: 1, workflow_runs: [GITHUB_RUN] });

    const result = await listWorkflowRuns(github, {
      owner: "dcblanton78",
      repo: "ci-triage-agent",
      limit: 5,
    });

    expect(calls).toEqual([
      {
        path: "/repos/dcblanton78/ci-triage-agent/actions/runs?status=failure&per_page=5",
        options: { cache: false },
      },
    ]);
    expect(result.isError).toBeUndefined();
    expect(parse(result)).toEqual({
      totalFailedRuns: 1,
      runs: [
        {
          id: 49401633147,
          workflow: "Demo e2e",
          title: "Run the demo app's Playwright suite in CI",
          branch: "main",
          event: "push",
          attempt: 1,
          createdAt: "2026-12-14T21:50:30Z",
          url: "https://github.com/dcblanton78/ci-triage-agent/actions/runs/49401633147",
        },
      ],
    });
  });

  it("narrows to one workflow when its file name is given", async () => {
    const { github, calls } = fakeGitHub({ total_count: 0, workflow_runs: [] });

    await listWorkflowRuns(github, {
      owner: "freeCodeCamp",
      repo: "freeCodeCamp",
      workflow: "e2e-playwright.yml",
      limit: 10,
    });

    expect(calls[0]?.path).toBe(
      "/repos/freeCodeCamp/freeCodeCamp/actions/workflows/e2e-playwright.yml/runs?status=failure&per_page=10",
    );
  });

  it("accepts a run with no branch", async () => {
    const { github } = fakeGitHub({
      total_count: 1,
      workflow_runs: [{ ...GITHUB_RUN, head_branch: null }],
    });

    const result = await listWorkflowRuns(github, { owner: "o", repo: "r", limit: 1 });

    expect(result.isError).toBeUndefined();
    expect(parse(result)).toMatchObject({ runs: [{ branch: null }] });
  });

  it("returns an error result instead of throwing when GitHub fails", async () => {
    const github: GitHubClient = {
      getText: unexpectedGetText,
      getJson: () => Promise.reject(new Error("GitHub GET /repos/o/r/actions/runs failed: 404")),
    };

    const result = await listWorkflowRuns(github, { owner: "o", repo: "r", limit: 1 });

    expect(result.isError).toBe(true);
    expect(textOf(result)).toBe(
      "Could not list workflow runs: GitHub GET /repos/o/r/actions/runs failed: 404",
    );
  });
});
