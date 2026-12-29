import type { McpStdioServerConfig } from "@anthropic-ai/claude-agent-sdk";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";

/** The name the agent knows the server by. Its tools become mcp__github__<tool>. */
export const GITHUB_SERVER = "github";

/**
 * The only GitHub tools the agent may call. list_workflow_runs is left out on purpose:
 * the agent is given the run to triage, so it has no reason to browse others.
 */
export const GITHUB_TOOLS = [
  `mcp__${GITHUB_SERVER}__get_failed_jobs`,
  `mcp__${GITHUB_SERVER}__get_job_log`,
];

/** The server's other tools, removed from Claude's context entirely. */
export const GITHUB_HIDDEN_TOOLS = [`mcp__${GITHUB_SERVER}__list_workflow_runs`];

const SERVER_ENTRY = new URL("../../mcp-github-actions/src/index.ts", import.meta.url);

/**
 * Starts packages/mcp-github-actions as a subprocess that speaks MCP over stdio.
 * The server reads GITHUB_TOKEN from .env itself, so the agent never handles it.
 * tsx runs the TypeScript directly; resolving it to an absolute path here means it
 * works whichever folder the agent is started from.
 * When CI_TRIAGE_EVIDENCE_DIR is set, it's passed on as an absolute path, which puts the
 * server in offline mode: it reads that Eval Case's evidence/ folder and nothing else.
 */
export function githubServerConfig(
  env: NodeJS.ProcessEnv = process.env,
  cwd: string = process.cwd(),
): McpStdioServerConfig {
  const evidenceDir = env.CI_TRIAGE_EVIDENCE_DIR;
  return {
    type: "stdio",
    command: process.execPath,
    args: ["--import", import.meta.resolve("tsx"), fileURLToPath(SERVER_ENTRY)],
    ...(evidenceDir === undefined
      ? {}
      : { env: { CI_TRIAGE_EVIDENCE_DIR: absoluteEvidenceDir(evidenceDir, env, cwd) } }),
  };
}

/**
 * Makes a relative CI_TRIAGE_EVIDENCE_DIR absolute before it reaches the server, whose working
 * directory may differ from the folder the command was typed in. `pnpm --filter` runs the agent
 * from packages/agent/ but records that folder in INIT_CWD, so a path typed at the repo root,
 * like evals/cases/.../evidence, resolves from there. A blank value is passed on unchanged, so
 * the server reports it.
 */
function absoluteEvidenceDir(value: string, env: NodeJS.ProcessEnv, cwd: string): string {
  if (value.trim() === "") {
    return value;
  }
  return resolve(env.INIT_CWD ?? cwd, value.trim());
}
