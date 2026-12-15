import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import type { CallToolResult } from "@modelcontextprotocol/sdk/types.js";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { GitHubClient } from "./github.js";
import { createServer } from "./server.js";
import { textOf } from "./test-utils.js";

/** A GitHub client that fails loudly if a test reaches GitHub without meaning to. */
const unusedGitHub: GitHubClient = {
  getJson: () => Promise.reject(new Error("This test should not call GitHub")),
};

/** Connects a real MCP client to the server through an in-memory pipe instead of stdio. */
async function connect(): Promise<Client> {
  const [clientTransport, serverTransport] = InMemoryTransport.createLinkedPair();
  await createServer(unusedGitHub).connect(serverTransport);
  const client = new Client({ name: "test-client", version: "0.0.0" });
  await client.connect(clientTransport);
  return client;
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

    expect(tools.map((tool) => tool.name)).toEqual(["list_workflow_runs"]);
    for (const tool of tools) {
      expect(tool.annotations?.readOnlyHint).toBe(true);
    }
  });

  it("rejects an owner that could change which GitHub endpoint is called", async () => {
    const result = (await client.callTool({
      name: "list_workflow_runs",
      arguments: { owner: "../../user", repo: "anything" },
    })) as CallToolResult;

    // The SDK validates the input schema before the handler runs, so unusedGitHub is never reached.
    expect(result.isError).toBe(true);
    expect(textOf(result)).not.toContain("should not call GitHub");
  });
});
