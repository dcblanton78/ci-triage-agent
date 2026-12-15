import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { GitHubClient } from "./github.js";
import { GitHubName } from "./runs.js";

const StepSchema = z.object({
  number: z.number(),
  name: z.string(),
  conclusion: z.string().nullable(),
});

const JobSchema = z.object({
  id: z.number(),
  name: z.string(),
  conclusion: z.string().nullable(),
  html_url: z.string(),
  steps: z.array(StepSchema).default([]),
});

const JobListSchema = z.object({
  total_count: z.number(),
  jobs: z.array(JobSchema),
});

export const getFailedJobsInput = {
  owner: GitHubName.describe("Repository owner"),
  repo: GitHubName.describe("Repository name"),
  run_id: z.number().int().positive().describe("The run's id, from list_workflow_runs"),
  attempt: z.number().int().positive().describe("The run's attempt, from list_workflow_runs"),
};

export interface GetFailedJobsArgs {
  owner: string;
  repo: string;
  run_id: number;
  attempt: number;
}

/** Lists the failed jobs of one run attempt, each with the steps that failed. */
export async function getFailedJobs(
  github: GitHubClient,
  args: GetFailedJobsArgs,
): Promise<CallToolResult> {
  const { owner, repo, run_id, attempt } = args;

  try {
    // Cached: a finished attempt's jobs never change. list_workflow_runs only returns
    // failed runs, which are always finished, so we never cache a run that's still going.
    const list = await github.getJson(
      `/repos/${owner}/${repo}/actions/runs/${String(run_id)}/attempts/${String(attempt)}/jobs?per_page=100`,
      JobListSchema,
      { cache: true },
    );

    const failedJobs = list.jobs
      .filter((job) => job.conclusion === "failure")
      .map((job) => ({
        jobId: job.id,
        name: job.name,
        url: job.html_url,
        failedSteps: job.steps
          .filter((step) => step.conclusion === "failure")
          .map((step) => step.name),
      }));

    return {
      content: [
        {
          type: "text",
          text: JSON.stringify({ totalJobs: list.total_count, failedJobs }, null, 2),
        },
      ],
    };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: `Could not get the run's jobs: ${message}` }],
      isError: true,
    };
  }
}
