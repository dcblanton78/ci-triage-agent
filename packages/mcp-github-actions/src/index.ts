import { loadEnvFile } from "node:process";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { createGitHubClient } from "./github.js";
import { createServer } from "./server.js";

// stdout carries the MCP protocol, so anything else written there corrupts it.
// Log only with console.error, which goes to stderr.

// The server reads the repo's .env itself: MCP clients launch it with only a few
// safe environment variables, so GITHUB_TOKEN wouldn't arrive any other way.
const ENV_FILE = new URL("../../../.env", import.meta.url);
try {
  loadEnvFile(ENV_FILE);
} catch {
  // No .env file: fall back to the environment as given, e.g. a token set in CI.
}

const token = process.env.GITHUB_TOKEN?.trim();
if (!token) {
  console.error("GITHUB_TOKEN is not set. Add a read-only token to .env (see .env.example).");
  process.exit(1);
}

// Cached GitHub responses live in <repo>/.cache/github/ (gitignored). The trailing "/" matters.
const github = createGitHubClient({
  token,
  cacheDir: new URL("../../../.cache/github/", import.meta.url),
});

const server = createServer(github);
await server.connect(new StdioServerTransport());
console.error("github-actions MCP server running on stdio");
