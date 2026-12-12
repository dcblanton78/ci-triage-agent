import { query } from "@anthropic-ai/claude-agent-sdk";
import { loadEnv } from "./env.js";
import { createTriageServer } from "./tools.js";

loadEnv();

const REPORT = new URL("../fixtures/playwright-report.json", import.meta.url);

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
    maxBudgetUsd: 0.5,
  },
});

for await (const message of run) {
  if (message.type === "assistant") {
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
  }
}
