import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";

const API_URL = "https://api.github.com";

export interface GitHubClientOptions {
  /** A read-only token. Never logged or put in error messages. */
  token: string;
  /** Where cached responses are saved, e.g. <repo>/.cache/github/ */
  cacheDir: URL;
  /** Tests pass a fake; real code uses the global fetch. */
  fetchFn?: typeof fetch;
}

export interface GetOptions {
  /** Cache only data that can't change, such as a finished run's jobs. */
  cache: boolean;
}

export interface GitHubClient {
  getJson<T>(path: string, schema: z.ZodType<T>, options: GetOptions): Promise<T>;
}

/** "/repos/a/b/actions/runs/1/jobs" → "repos_a_b_actions_runs_1_jobs.json" */
function cacheFileName(path: string): string {
  return `${path.replaceAll(/[^a-zA-Z0-9]+/g, "_").replace(/^_/, "")}.json`;
}

export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const fetchFn = options.fetchFn ?? fetch;

  async function getJson<T>(path: string, schema: z.ZodType<T>, { cache }: GetOptions): Promise<T> {
    const cacheFile = new URL(cacheFileName(path), options.cacheDir);

    let json: unknown;
    if (cache && existsSync(cacheFile)) {
      json = JSON.parse(readFileSync(cacheFile, "utf8"));
    } else {
      const response = await fetchFn(`${API_URL}${path}`, {
        headers: {
          Accept: "application/vnd.github+json",
          Authorization: `Bearer ${options.token}`,
          "X-GitHub-Api-Version": "2026-03-10",
        },
      });
      if (!response.ok) {
        throw new Error(
          `GitHub GET ${path} failed: ${String(response.status)} ${response.statusText}`,
        );
      }
      json = await response.json();
    }

    const result = schema.safeParse(json);
    if (!result.success) {
      throw new Error(
        `Unexpected response from GitHub GET ${path} \n${z.prettifyError(result.error)}`,
      );
    }
    if (cache && !existsSync(cacheFile)) {
      mkdirSync(options.cacheDir, { recursive: true });
      writeFileSync(cacheFile, JSON.stringify(json, null, 2));
    }
    return result.data;
  }

  return { getJson };
}
