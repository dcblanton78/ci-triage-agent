import { query } from "@anthropic-ai/claude-agent-sdk";
import { assertApiKeySource, loadEnv } from "./env.js";
import { createTriageServer } from "./tools.js";
import { collectFailures, loadReport } from "@ci-triage/playwright-report";
import { FIXTURE_ANSWER_KEY, scoreTriage } from "./score.js";
import { TriageSchema } from "./triage.js";
import { z } from "zod";

loadEnv();

const REPORT = new URL("../../../apps/demo-app/playwright-report/report.json", import.meta.url);

// The tests that failed in this run, read before calling Claude so a missing report fails for free.
const failedTests = collectFailures(loadReport(REPORT)).map((failure) =>
  failure.titlePath.join(" › "),
);

const SYSTEM_PROMPT = `You triage failed CI runs. Call get_failures to see the failing tests, then for each one say which category it belongs to and why:
- product-bug: the application behaves incorrectly
- test-bug: the test itself is wrong
- environment: infrastructure the tests depend on was unavailable
- flaky: failed and then passed on retry, with no code change`;

const run = query({
  prompt: "Triage the failures in this CI run.",
  options: {
    model: "claude-opus-5-5",
    systemPrompt: SYSTEM_PROMPT,
    mcpServers: { triage: createTriageServer(REPORT) },
    tools: [],
    allowedTools: ["mcp__triage__get_failures"],
    settingSources: [],
    maxTurns: 5,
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
  } else if (message.type === "assistant") {
    for (const block of message.message.content) {
      if (block.type === "text") {
        console.log(`\nClaude: ${block.text}`);
      } else if (block.type === "tool_use") {
        console.log(`\n→ tool call: ${block.name}`);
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

    if (message.subtype === "success") {
      const triage = TriageSchema.safeParse(message.structured_output);
      if (!triage.success) {
        console.error(`Claude's answer didn't match the schema:\n${z.prettifyError(triage.error)}`);
        process.exitCode = 1;
      } else {
        for (const failure of triage.data.failures) {
          console.log(`${failure.category.padEnd(12)} ${failure.test}`);
        }

        const score = scoreTriage(triage.data, FIXTURE_ANSWER_KEY, failedTests);
        console.log(`\nScore: ${String(score.correct)}/${String(score.total)}`);
        for (const mistake of score.mistakes) {
          console.log(`  ✗ ${mistake.test}: expected ${mistake.expected}, got ${mistake.actual}`);
        }
        if (score.mistakes.length > 0) {
          process.exitCode = 1;
        }
      }
    }
  }
}
