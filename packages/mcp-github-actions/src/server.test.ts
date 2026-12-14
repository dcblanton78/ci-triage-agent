import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createServer } from "./server.js";

/** Connects a real MCP client to the server through an in-memory pipe instead of stdio. */
async function connect(): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createServer().connect(serverTransport);
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await client.connect(clientTransport);
  return client;
}

/** The text of a tool result's first block. */
function textOf(result: CallToolResult): string {
  const block = result.content[0];
  if (block?.type !== "text") {
    throw new Error("Expected a text block");
  }
  return block.text;
}

describe("github-actions MCP server", () => {
  let client: Client;

  beforeEach(async () => {
    client = await connect();
  });

  afterEach(async () => {
    await client.close();
  });

  it("lists its tools, all marked read-only", async () => {
    const { tools } = await client.listTools();

    expect(tools.map((tool) => tool.name)).toEqual(["ping"]);
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
    }
  });

  it("answers ping", async () => {
    const result = await client.callTool({ name: "ping", arguments: { message: "hello" } });

    expect(textOf(result as CallToolResult)).toBe("pong: hello");
  });
});
