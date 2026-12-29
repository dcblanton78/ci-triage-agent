import { loadEnvFile } from "node:process";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { EVIDENCE_DIR_VAR, evidenceCacheDir } from "./evidence.js";
import { createGitHubClient, offlineFetch } from "./github.js";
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

// Offline mode: when CI_TRIAGE_EVIDENCE_DIR names an Eval Case's evidence/ folder, every
// response comes from that snapshot. Nothing is fetched or written, and no token is needed.
let evidenceDir: URL | undefined;
const evidenceValue = process.env[EVIDENCE_DIR_VAR];
if (evidenceValue !== undefined) {
  try {
    evidenceDir = evidenceCacheDir(evidenceValue);
  } catch (error) {
    console.error(error instanceof Error ? error.message : String(error));
    process.exit(1);
  }
}

const token = process.env.GITHUB_TOKEN?.trim() ?? "";
if (!evidenceDir && !token) {
  console.error("GITHUB_TOKEN is not set. Add a read-only token to .env (see .env.example).");
  process.exit(1);
}

// Online, cached GitHub responses live in <repo>/.cache/github/ (gitignored); offline, in the
// Eval Case's evidence/ folder. Either way, the trailing "/" matters.
const github = createGitHubClient({
  token: evidenceDir ? "" : token,
  cacheDir: evidenceDir ?? new URL("../../../.cache/github/", import.meta.url),
  fetchFn: evidenceDir ? offlineFetch : fetch,
});
if (evidenceDir) {
  console.error(`offline: reading evidence from ${evidenceDir.pathname}`);
}

const server = createServer(github);
await server.connect(new StdioServerTransport());
console.error("github-actions MCP server running on stdio");
