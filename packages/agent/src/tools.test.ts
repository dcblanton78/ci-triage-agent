import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { describe, expect, it } from "vitest";
import { getFailuresResult } from "./tools.js";

/** Returns the text of a tool result's first content block. */
function textOf(result: CallToolResult): string {
  const block = result.content[0];
  if (block?.type !== "text") {
    throw new Error("Expected the tool result to start with a text block");
  }
  return block.text;
}

describe("getFailuresResult", () => {
  it("returns the fixture's four failures as JSON text", () => {
    const result = getFailuresResult(
      new URL("../../playwright-report/fixtures/playwright-report.json", import.meta.url),
    );

    expect(result.isError).toBeUndefined();
    expect(JSON.parse(textOf(result))).toHaveLength(4);
  });

  it("returns an error result, not a crash, when the report is missing", () => {
    const result = getFailuresResult(new URL("../fixtures/does-not-exist.json", import.meta.url));

    expect(result.isError).toBe(true);
    expect(textOf(result)).toContain("Could not read the report");
  });
});
