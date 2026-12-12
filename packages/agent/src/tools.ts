import { createSdkMcpServer, tool } from "@anthropic-ai/claude-agent-sdk";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { collectFailures } from "./failures.js";
import { loadReport } from "./report.js";

/** Builds the get_failures tool result: the failures as JSON, or an error Claude can read. */
export function getFailuresResult(reportUrl: URL): CallToolResult {
  try {
    const failures = collectFailures(loadReport(reportUrl));
    return { content: [{ type: "text", text: JSON.stringify(failures, null, 2) }] };
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    return {
      content: [{ type: "text", text: `Could not read the report: ${message}` }],
      isError: true,
    };
  }
}

/** An MCP server with one read-only tool. The report path is fixed here; Claude can't choose it. */
export function createTriageServer(reportUrl: URL) {
  const getFailures = tool(
    "get_failures",
    "Returns every failing or flaky test from the CI run's Playwright report, with the error from each attempt.",
    {},
    () => Promise.resolve(getFailuresResult(reportUrl)),
    { annotations: { readOnlyHint: true } },
  );

  return createSdkMcpServer({ name: "triage", tools: [getFailures] });
}
