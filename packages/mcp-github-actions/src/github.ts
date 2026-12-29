import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { z } from "zod";

const API_URL = "https://api.github.com";
export const offlineFetch: typeof fetch = (input) =>
  Promise.reject(
    new Error("Offline cache miss: " + (input instanceof Request ? input.url : input.toString())),
  );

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
  /** For endpoints that answer with text, such as a job's log. */
  getText(path: string, options: GetOptions): Promise<string>;
}

/** "/repos/a/b/actions/runs/1/jobs", "json" → "repos_a_b_actions_runs_1_jobs.json" */
function cacheFileName(path: string, extension: string): string {
  return `${path.replaceAll(/[^a-zA-Z0-9]+/g, "_").replace(/^_/, "")}.${extension}`;
}

export function createGitHubClient(options: GitHubClientOptions): GitHubClient {
  const fetchFn = options.fetchFn ?? fetch;

  /**
   * GETs a path from the GitHub API. Some endpoints, such as job logs, answer with a
   * redirect to a signed download URL on another host. Redirects are followed by hand
   * so the token only ever goes to api.github.com: the download URL carries its own
   * short-lived credential, so it needs no token, and it is never put in an error message.
   */
  async function get(path: string): Promise<Response> {
    const response = await fetchFn(`${API_URL}${path}`, {
      headers: {
        Accept: "application/vnd.github+json",
        Authorization: `Bearer ${options.token}`,
        "X-GitHub-Api-Version": "2026-03-10",
      },
      redirect: "manual",
    });

    if (response.status >= 300 && response.status < 400) {
      const location = response.headers.get("location");
      if (!location) {
        throw new Error(`GitHub GET ${path} redirected without a Location header`);
      }
      if (new URL(location).origin === API_URL) {
        throw new Error(
          `GitHub GET ${path} redirected within the API (${String(response.status)}); was the repository renamed?`,
        );
      }
      const download = await fetchFn(location);
      if (!download.ok) {
        throw new Error(
          `Download for GitHub GET ${path} failed: ${String(download.status)} ${download.statusText}`,
        );
      }
      return download;
    }

    if (!response.ok) {
      throw new Error(
        `GitHub GET ${path} failed: ${String(response.status)} ${response.statusText}`,
      );
    }
    return response;
  }

  async function getJson<T>(path: string, schema: z.ZodType<T>, { cache }: GetOptions): Promise<T> {
    const cacheFile = new URL(cacheFileName(path, "json"), options.cacheDir);

    let json: unknown;
    if (cache && existsSync(cacheFile)) {
      json = JSON.parse(readFileSync(cacheFile, "utf8"));
    } else {
      json = await (await get(path)).json();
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

  async function getText(path: string, { cache }: GetOptions): Promise<string> {
    // ".log" because the only text endpoint so far is job logs. The collector script
    // saves logs under the same name, so the server reads what it collected.
    const cacheFile = new URL(cacheFileName(path, "log"), options.cacheDir);

    if (cache && existsSync(cacheFile)) {
      return readFileSync(cacheFile, "utf8");
    }
    const text = await (await get(path)).text();
    if (cache) {
      mkdirSync(options.cacheDir, { recursive: true });
      writeFileSync(cacheFile, text);
    }
    return text;
  }

  return { getJson, getText };
}
