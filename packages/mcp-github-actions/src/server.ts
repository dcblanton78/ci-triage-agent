import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { GitHubClient } from "./github.js";
import { listWorkflowRuns, listWorkflowRunsInput } from "./runs.js";

/**
 * Builds the GitHub Actions MCP server with its tools registered, but not yet
 * connected to anything. index.ts connects it to stdio; the tests connect it in memory.
 * Every GitHub request goes through `github`, so tests can pass a fake client.
 */
export function createServer(github: GitHubClient): McpServer {
  const server = new McpServer({ name: "github-actions", version: "0.0.0" });

  server.registerTool(
    "list_workflow_runs",
    {
      description:
        "Lists a repository's most recent failed GitHub Actions runs, newest first. Use the run ids with get_failed_jobs.",
      inputSchema: listWorkflowRunsInput,
      annotations: { readOnlyHint: true },
    },
    (args) => listWorkflowRuns(github, args),
  );

  return server;
}
