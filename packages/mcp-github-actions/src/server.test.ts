import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { GitHubClient } from "./github.js";
import { createServer } from "./server.js";
import { textOf, unexpectedGetText } from "./test-utils.js";

/** A GitHub client that fails loudly if a test reaches GitHub without meaning to. */
const unusedGitHub: GitHubClient = {
  getText: unexpectedGetText,
  getJson: () => Promise.reject(new Error("This test should not call GitHub")),
};

/** Connects a real MCP client to the server through an in-memory pipe instead of stdio. */
async function connect(github: GitHubClient = unusedGitHub): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createServer(github).connect(serverTransport);
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await client.connect(clientTransport);
  return client;
}

describe("github-actions MCP server", () => {
  let client: Client;

  beforeEach(async () => {
    client = await connect();
  });

  afterEach(async () => {
    await client.close();
  });

  it("lists its tools, all marked read-only", async () => {
    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name)).toEqual([
      "list_workflow_runs",
      "get_failed_jobs",
      "get_job_log",
    ]);
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
    }
  });

  it("rejects an owner that could change which GitHub endpoint is called", async () => {
    const result = (await client.callTool({
      name: "list_workflow_runs",
      arguments: { owner: "../../user", repo: "anything" },
    })) as CallToolResult;

    // The SDK validates the input schema before the handler runs, so unusedGitHub is never reached.
    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toContain("should not call GitHub");
  });
  it("dispatches get_failed_jobs through MCP", async () => {
    let requestedPath = "";
    const github: GitHubClient = {
      getText: unexpectedGetText,
      getJson: (path, schema) => {
        requestedPath = path;
        return Promise.resolve(
          schema.parse({
            total_count: 1,
            jobs: [
              {
                id: 7,
                name: "ci",
                conclusion: "failure",
                html_url: "https://example.test/7",
                steps: [{ number: 1, name: "Test", conclusion: "failure" }],
              },
            ],
          }),
        );
      },
    };
    await client.close();
    client = await connect(github);
    const result = (await client.callTool({
      name: "get_failed_jobs",
      arguments: { owner: "octo", repo: "repo", run_id: 42, attempt: 2 },
    })) as CallToolResult;
    expect(requestedPath).toBe("/repos/octo/repo/actions/runs/42/attempts/2/jobs?per_page=100");
    expect(JSON.parse(textOf(result))).toEqual({
      totalJobs: 1,
      failedJobs: [{ jobId: 7, name: "ci", url: "https://example.test/7", failedSteps: ["Test"] }],
    });
  });
  it("rejects an invalid attempt before calling GitHub", async () => {
    const result = (await client.callTool({
      name: "get_failed_jobs",
      arguments: { owner: "octo", repo: "repo", run_id: 42, attempt: 0 },
    })) as CallToolResult;
    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toContain("should not call GitHub");
  });
  it("dispatches get_job_log through MCP", async () => {
    let requestedPath = "";
    const github: GitHubClient = {
      getJson: () => Promise.reject(new Error("This test should not call getJson")),
      getText: (path) => {
        requestedPath = path;
        return Promise.resolve(
          "Running 1 test using 1 worker\n  1 failed\n##[error]Process completed with exit code 1.",
        );
      },
    };
    await client.close();
    client = await connect(github);
    const result = (await client.callTool({
      name: "get_job_log",
      arguments: { owner: "octo", repo: "repo", job_id: 7 },
    })) as CallToolResult;
    expect(requestedPath).toBe("/repos/octo/repo/actions/jobs/7/logs");
    expect(textOf(result)).toContain(
      "Running 1 test using 1 worker\n  1 failed\n----- END LOG -----",
    );
  });
  it("rejects an invalid job id before calling GitHub", async () => {
    const result = (await client.callTool({
      name: "get_job_log",
      arguments: { owner: "octo", repo: "repo", job_id: -1 },
    })) as CallToolResult;
    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toContain("should not call GitHub");
  });
});
