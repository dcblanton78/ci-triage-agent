import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { GitHubClient } from "./github.js";

/** The fields of a workflow run passed on to Claude. GitHub sends about 80; these help triage. */
const RunSchema = z.object({
  id: z.number(),
  name: z.string().nullable(),
  display_title: z.string(),
  head_branch: z.string().nullable(),
  event: z.string(),
  run_attempt: z.number(),
  created_at: z.string(),
  html_url: z.string(),
});

const RunListSchema = z.object({
  total_count: z.number(),
  workflow_runs: z.array(RunSchema),
});

/** Owner, repo and workflow names go into the URL, so allow only characters GitHub allows. */
export const GitHubName = z.string().regex(/^[\w.-]+$/, "Letters, digits, '.', '-' and '_' only");

export const listWorkflowRunsInput = {
  owner: GitHubName.describe("Repository owner, e.g. freeCodeCamp"),
  repo: GitHubName.describe("Repository name, e.g. freeCodeCamp"),
  workflow: GitHubName.optional().describe(
    "Workflow file name, e.g. node.js-tests.yml (freeCodeCamp runs Playwright inside it) or ci.yml (Rocket.Chat). Omit for all workflows.",
  ),
  limit: z.number().int().min(1).max(30).default(10).describe("How many runs, newest first"),
};

export interface ListWorkflowRunsArgs {
  owner: string;
  repo: string;
  workflow?: string | undefined;
  limit: number;
}

/** Lists a repo's most recent failed workflow runs. */
export async function listWorkflowRuns(
  github: GitHubClient,
  args: ListWorkflowRunsArgs,
): Promise<CallToolResult> {
  const { owner, repo, workflow, limit } = args;
  const runsPath =
    workflow === undefined
      ? `/repos/${owner}/${repo}/actions/runs`
      : `/repos/${owner}/${repo}/actions/workflows/${workflow}/runs`;

  try {
    const list = await github.getJson(
      `${runsPath}?status=failure&per_page=${String(limit)}`,
      RunListSchema,
      { cache: false },
    );
    const runs = list.workflow_runs.map((run) => ({
      id: run.id,
      workflow: run.name,
      title: run.display_title,
      branch: run.head_branch,
      event: run.event,
      attempt: run.run_attempt,
      createdAt: run.created_at,
      url: run.html_url,
    }));
    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ totalFailedRuns: list.total_count, runs }, null, 2),
        },
      ],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: `Could not list workflow runs: ${message}` }],
      isError: true,
    };
  }
}
