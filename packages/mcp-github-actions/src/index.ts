import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createServer } from "./server.js";

// stdout carries the MCP protocol, so anything else written there corrupts it.
// Log only with console.error, which goes to stderr.
const server = createServer();
await server.connect(new StdioServerTransport());
console.error("github-actions MCP server running on stdio");
