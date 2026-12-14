import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";

/**
 * Builds the GitHub Actions MCP server with its tools registered, but not yet
 * connected to anything. index.ts connects it to stdio; the tests connect it in memory.
 */
export function createServer(): McpServer {
  const server = new McpServer({ name: "github-actions", version: "0.0.0" });

  // Temporary tool for step 2.1: proves the server starts and a client can call it.
  // Replaced by the three GitHub tools in the next steps.
  server.registerTool(
    "ping",
    {
      description: "Replies with pong and echoes the message. Used to check the server is running.",
      inputSchema: { message: z.string().optional().describe("Any text to echo back") },
      annotations: { readOnlyHint: true },
    },
    ({ message }): Promise<CallToolResult> =>
      Promise.resolve({
        content: [{ type: "text", text: message === undefined ? "pong" : `pong: ${message}` }],
      }),
  );

  return server;
}
