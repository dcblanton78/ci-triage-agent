import type { ServerResponse } from "node:http";
import { defineConfig } from "vite";
import type { Plugin } from "vite";

const PRODUCTS = ["Desk lamp", "Floor lamp", "Lamp shade", "Office chair", "Bookshelf"];

function sendJson(res: ServerResponse, status: number, body: unknown): void {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json");
  res.end(JSON.stringify(body));
}

/** A fake backend served by the Vite dev server, so the demo needs no separate API process. */
function fakeApi(): Plugin {
  return {
    name: "demo-fake-api",
    configureServer(server) {
      // Search answers after a random delay of 100–2000 ms, like a slow search index.
      // PLANTED flaky: search.spec.ts waits only 1000 ms, so it fails whenever the delay is long.
      server.middlewares.use("/api/search", (req, res) => {
        const query = new URL(req.url ?? "/", "http://localhost").searchParams.get("q") ?? "";
        const results = PRODUCTS.filter((name) => name.toLowerCase().includes(query.toLowerCase()));
        const delayMs = 100 + Math.floor(Math.random() * 1900);
        console.log(
          `[demo-api] search "${query}": ${String(results.length)} results in ${String(delayMs)} ms`,
        );
        setTimeout(() => {
          sendJson(res, 200, { results });
        }, delayMs);
      });

      // Accepts a reset request. In a real deployment this hands the email to an SMTP server,
      // which the tests read back through Mailpit on port 8025.
      server.middlewares.use("/api/password-reset", (req, res) => {
        if (req.method !== "POST") {
          sendJson(res, 405, { error: "Use POST" });
          return;
        }
        sendJson(res, 202, { status: "queued" });
      });
    },
  };
}

export default defineConfig({
  plugins: [fakeApi()],
  server: { port: 5173, strictPort: true },
});
