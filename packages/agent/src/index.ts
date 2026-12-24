import { mkdirSync, writeFileSync } from "node:fs";
import { query, type McpServerConfig } from "@anthropic-ai/claude-agent-sdk";
import { collectFailures, loadReport } from "@ci-triage/playwright-report";
import { z } from "zod";
import { parseTarget, type Target } from "./cli.js";
import { assertApiKeySource, loadEnv } from "./env.js";
import {
  GITHUB_HIDDEN_TOOLS,
  GITHUB_SERVER,
  GITHUB_TOOLS,
  githubServerConfig,
} from "./github-server.js";
import { assertOnlyAllowedTools, assertServersConnected } from "./guards.js";
import { systemPrompt, userPrompt } from "./prompts.js";
import { FIXTURE_ANSWER_KEY, scoreTriage } from "./score.js";
import { createTriageServer } from "./tools.js";
import { TriageSchema, type Triage } from "./triage.js";

loadEnv();

// Read the command line before anything costs money: a typo fails here, for free.
const target: Target = parseTarget(process.argv.slice(2));

const REPORT = new URL("../../../apps/demo-app/playwright-report/report.json", import.meta.url);
const RESULTS_DIR = new URL("../../../.cache/triage/", import.meta.url);

// The SDK adds this tool when outputFormat is set: it's how Claude hands back the triage.
// It only returns the answer, so the allowlist check accepts it.
const ANSWER_TOOL = "StructuredOutput";

/**
 * Which MCP server and tools the agent gets. Each mode sees only the tools it needs:
 * allowedTools approves them in advance, and disallowedTools removes the server's
 * other tools from Claude's context.
 */
function toolsFor(target: Target): {
  mcpServers: Record<string, McpServerConfig>;
  allowedTools: string[];
  disallowedTools: string[];
} {
  if (target.mode === "demo") {
    return {
      mcpServers: { triage: createTriageServer(REPORT) },
      allowedTools: ["mcp__triage__get_failures"],
      disallowedTools: [],
    };
  }
  return {
    mcpServers: { [GITHUB_SERVER]: githubServerConfig() },
    allowedTools: GITHUB_TOOLS,
    disallowedTools: GITHUB_HIDDEN_TOOLS,
  };
}
const agentTools = toolsFor(target);

// Demo only: the tests that failed in this run, read before calling Claude so a missing
// report fails for free. The score counts only these.
const failedTests =
  target.mode === "demo"
    ? collectFailures(loadReport(REPORT)).map((failure) => failure.titlePath.join(" › "))
    : [];

const run = query({
  prompt: userPrompt(target),
  options: {
    model: "claude-opus-5-5",
    systemPrompt: systemPrompt(target),
    ...agentTools,
    // No built-in tools (no shell, no file access), no settings files, and only the
    // MCP servers above: nothing from user or project config, plugins or connectors.
    tools: [],
    settingSources: [],
    strictMcpConfig: true,
    // A real run needs a turn for the jobs, one or more for the logs, and one for the answer.
    maxTurns: target.mode === "demo" ? 5 : 10,
    maxBudgetUsd: 1.0,
    outputFormat: {
      type: "json_schema",
      schema: z.toJSONSchema(TriageSchema, { target: "draft-7" }),
    },
  },
});

for await (const message of run) {
  if (message.type === "system" && message.subtype === "init") {
    // Which credential pays for this run. 'ANTHROPIC_API_KEY' means the key from .env or the shell.
    console.log(`[init] model: ${message.model}, credentials: ${message.apiKeySource}`);
    assertApiKeySource(message.apiKeySource);

    // Both checks run before any model call, so a failure here costs nothing.
    for (const server of message.mcp_servers) {
      console.log(`[init] MCP server ${server.name}: ${server.status}`);
    }
    console.log(`[init] tools: ${message.tools.join(", ")}`);
    assertServersConnected(message.mcp_servers);
    assertOnlyAllowedTools(message.tools, [...agentTools.allowedTools, ANSWER_TOOL]);
  } else if (message.type === "assistant") {
    for (const block of message.message.content) {
      if (block.type === "text") {
        console.log(`\nClaude: ${block.text}`);
      } else if (block.type === "tool_use") {
        console.log(`\n→ tool call: ${block.name} ${JSON.stringify(block.input)}`);
      }
    }
  } else if (message.type === "result") {
    console.log(
      `\n[${message.subtype}] turns: ${String(message.num_turns)}, cost: $${message.total_cost_usd.toFixed(4)}`,
    );
    // Where the cost went, per model: tokens in, tokens out (thinking included), and cache reads.
    for (const [model, usage] of Object.entries(message.modelUsage)) {
      console.log(
        `  ${model}: input ${String(usage.inputTokens)}, output ${String(usage.outputTokens)}` +
          ` (thinking ${String(usage.thinkingTokens ?? 0)}), cache read ${String(usage.cacheReadInputTokens)},` +
          ` cache write ${String(usage.cacheCreationInputTokens)}, $${usage.costUSD.toFixed(4)}`,
      );
    }

    if (message.subtype !== "success") {
      process.exitCode = 1;
    } else {
      const triage = TriageSchema.safeParse(message.structured_output);
      if (!triage.success) {
        console.error(`Claude's answer didn't match the schema:\n${z.prettifyError(triage.error)}`);
        process.exitCode = 1;
      } else {
        for (const failure of triage.data.failures) {
          console.log(`${failure.category.padEnd(12)} ${failure.test}`);
        }
        if (target.mode === "demo") {
          reportScore(triage.data);
        } else {
          saveResult(target, triage.data, message.total_cost_usd);
        }
      }
    }
  }
}

/** Demo: compare with the answer key. */
function reportScore(triage: Triage): void {
  const score = scoreTriage(triage, FIXTURE_ANSWER_KEY, failedTests);
  console.log(`\nScore: ${String(score.correct)}/${String(score.total)}`);
  for (const mistake of score.mistakes) {
    console.log(`  ✗ ${mistake.test}: expected ${mistake.expected}, got ${mistake.actual}`);
  }
  if (score.mistakes.length > 0) {
    process.exitCode = 1;
  }
}

/**
 * Real run: there's no answer key yet, so save the triage, reasons and issue drafts for
 * labeling by hand. These files become the start of the eval set.
 */
function saveResult(
  target: Extract<Target, { mode: "ci" }>,
  triage: Triage,
  costUsd: number,
): void {
  const { owner, repo, runId, attempt } = target;
  const file = new URL(`${owner}_${repo}_${String(runId)}_${String(attempt)}.json`, RESULTS_DIR);
  mkdirSync(RESULTS_DIR, { recursive: true });
  writeFileSync(
    file,
    JSON.stringify(
      { owner, repo, runId, attempt, triagedAt: new Date().toISOString(), costUsd, ...triage },
      null,
      2,
    ),
  );
  console.log(`\nSaved to .cache/triage/${owner}_${repo}_${String(runId)}_${String(attempt)}.json`);
}
