/** One MCP server as the SDK reports it on the init message. */
export interface ServerStatus {
  name: string;
  status: string;
}

/**
 * Throws if any MCP server failed to start. A missing server would leave Claude
 * without its tools, and it would guess instead of reading the data.
 */
export function assertServersConnected(servers: ServerStatus[]): void {
  const down = servers.filter((server) => server.status !== "connected");
  if (down.length > 0) {
    const list = down.map((server) => `'${server.name}' (${server.status})`).join(", ");
    throw new Error(`MCP server not connected: ${list}. Its tools would be missing.`);
  }
}

/**
 * Throws if Claude can see any tool outside the allowlist. The SDK options already
 * hide everything else; this proves it on every run, so a tool added to a server
 * later, or one loaded from somewhere unexpected, stops the run instead of quietly
 * becoming available.
 */
export function assertOnlyAllowedTools(seen: string[], allowed: string[]): void {
  const extra = seen.filter((tool) => !allowed.includes(tool));
  if (extra.length > 0) {
    throw new Error(`Claude can see tools outside the allowlist: ${extra.join(", ")}`);
  }
}
