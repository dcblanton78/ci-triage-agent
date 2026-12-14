import { existsSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createGitHubClient } from "./github.js";

const TOKEN = "test-token-not-real";
const PATH = "/repos/octo/demo/actions/runs/1/jobs";
const JobsSchema = z.object({ total_count: z.number() });

/** A fake fetch that answers every request with the same status and JSON body. */
function fakeFetch(status: number, body: unknown) {
  return vi.fn<typeof fetch>(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
}

describe("createGitHubClient().getJson", () => {
  let cacheDir: URL;

  beforeEach(() => {
    // A fresh, empty cache folder per test. The trailing "/" matters: without it,
    // new URL(file, cacheDir) would replace the folder's last segment instead of going inside it.
    cacheDir = pathToFileURL(`${mkdtempSync(join(tmpdir(), "gh-cache-"))}/`);
  });

  afterEach(() => {
    rmSync(cacheDir, { recursive: true, force: true });
  });

  it("fetches with the token and API version, and returns the validated data", async () => {
    const fetchFn = fakeFetch(200, { total_count: 2, extra: "ignored" });
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    const data = await client.getJson(PATH, JobsSchema, { cache: false });

    expect(data).toEqual({ total_count: 2 });
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] ?? [];
    expect(url).toBe(`https://api.github.com${PATH}`);
    expect(init?.headers).toMatchObject({
      Authorization: `Bearer ${TOKEN}`,
      "X-GitHub-Api-Version": "2026-03-10",
    });
  });

  it("serves a cached response without calling GitHub again", async () => {
    const fetchFn = fakeFetch(200, { total_count: 2 });
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    const first = await client.getJson(PATH, JobsSchema, { cache: true });
    const second = await client.getJson(PATH, JobsSchema, { cache: true });

    expect(second).toEqual(first);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(readdirSync(cacheDir)).toEqual(["repos_octo_demo_actions_runs_1_jobs.json"]);
  });

  it("never reads or writes the cache when cache is false", async () => {
    const fetchFn = fakeFetch(200, { total_count: 2 });
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    await client.getJson(PATH, JobsSchema, { cache: false });
    await client.getJson(PATH, JobsSchema, { cache: false });

    expect(fetchFn).toHaveBeenCalledTimes(2);
    expect(readdirSync(cacheDir)).toEqual([]);
  });

  it("ignores an existing cached file when cache is false, so lists stay fresh", async () => {
    const fetchFn = fakeFetch(200, { total_count: 2 });
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    await client.getJson(PATH, JobsSchema, { cache: true });
    await client.getJson(PATH, JobsSchema, { cache: false });

    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it("throws on an HTTP error, naming the path and status but never the token", async () => {
    const client = createGitHubClient({
      token: TOKEN,
      cacheDir,
      fetchFn: fakeFetch(404, { message: "Not Found" }),
    });

    const error = await client.getJson(PATH, JobsSchema, { cache: true }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    const { message } = error as Error;
    expect(message).toContain(PATH);
    expect(message).toContain("404");
    expect(message).not.toContain(TOKEN);
  });

  it("throws on a wrong-shaped response and doesn't cache it", async () => {
    const client = createGitHubClient({
      token: TOKEN,
      cacheDir,
      fetchFn: fakeFetch(200, { total_count: "two" }),
    });

    await expect(client.getJson(PATH, JobsSchema, { cache: true })).rejects.toThrow(
      /Unexpected response from GitHub GET/,
    );
    expect(existsSync(new URL("repos_octo_demo_actions_runs_1_jobs.json", cacheDir))).toBe(false);
  });
});
