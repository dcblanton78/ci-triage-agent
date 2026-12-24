import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";

/** The text of a tool result's first block. Shared by the tests. */
export function textOf(result: CallToolResult): string {
  const block = result.content[0];
  if (block?.type !== "text") {
    throw new Error("Expected a text block");
  }
  return block.text;
}

/** For fake GitHub clients in tests that never fetch text: fails loudly if one does. */
export function unexpectedGetText(path: string): Promise<string> {
  return Promise.reject(new Error(`This test should not call getText (${path})`));
}
