import { describe, expect, it } from "vitest";
import { assertOnlyAllowedTools, assertServersConnected } from "./guards.js";

describe("assertServersConnected", () => {
  it("accepts connected servers", () => {
    expect(() => {
      assertServersConnected([{ name: "github", status: "connected" }]);
    }).not.toThrow();
  });
  it("names every server that isn't connected", () => {
    expect(() => {
      assertServersConnected([
        { name: "github", status: "failed" },
        { name: "other", status: "pending" },
      ]);
    }).toThrow(/'github' \(failed\), 'other' \(pending\)/);
  });
});

describe("assertOnlyAllowedTools", () => {
  const allowed = ["mcp__github__get_failed_jobs", "mcp__github__get_job_log", "StructuredOutput"];

  it("accepts exactly the allowed tools", () => {
    expect(() => {
      assertOnlyAllowedTools(allowed, allowed);
    }).not.toThrow();
  });
  it("accepts a subset of the allowed tools", () => {
    expect(() => {
      assertOnlyAllowedTools(["mcp__github__get_job_log"], allowed);
    }).not.toThrow();
  });
  it("names a tool outside the allowlist, such as one a server added later", () => {
    expect(() => {
      assertOnlyAllowedTools([...allowed, "mcp__github__list_workflow_runs"], allowed);
    }).toThrow(/mcp__github__list_workflow_runs/);
  });
  it("catches tools from servers nobody configured, such as connectors", () => {
    expect(() => {
      assertOnlyAllowedTools([...allowed, "mcp__claude_ai_Gmail__send_message"], allowed);
    }).toThrow(/Gmail/);
  });
});
