import { describe, expect, it } from "vitest";
import type { Target } from "./cli.js";
import { systemPrompt } from "./prompts.js";
import { CATEGORIES } from "./triage.js";

const TARGETS: readonly Target[] = [
  { mode: "demo" },
  { mode: "ci", owner: "freeCodeCamp", repo: "freeCodeCamp", runId: 1, attempt: 1 },
];

describe("systemPrompt", () => {
  describe.each(TARGETS)("in $mode mode", (target) => {
    // The prompt's category list is a separate string from the schema's CATEGORIES,
    // so a renamed or added category would otherwise drift silently.
    it.each(CATEGORIES)("defines %s", (category) => {
      expect(systemPrompt(target)).toContain(`- ${category}:`);
    });

    // The flaky-precedence rule from docs/adr/0001-flaky-takes-precedence.md.
    it("tells the agent to answer flaky even when it can see the cause", () => {
      expect(systemPrompt(target)).toMatch(/answer flaky even when you can see the cause/);
    });
  });
});
