import { existsSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createGitHubClient, offlineFetch } from "./github.js";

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
  describe("offline", () => {
    const MISSING_PATH = "/repos/octo/demo/actions/runs/2/jobs";

    it("reads cached JSON without fetching", async () => {
      const data = { total_count: 2 };
      writeFileSync(
        new URL("repos_octo_demo_actions_runs_1_jobs.json", cacheDir),
        JSON.stringify(data),
      );
      const refuseNetwork = vi.fn<typeof fetch>(offlineFetch);
      const client = createGitHubClient({ token: "", cacheDir, fetchFn: refuseNetwork });

      expect(await client.getJson(PATH, JobsSchema, { cache: true })).toEqual(data);
      expect(refuseNetwork).not.toHaveBeenCalled();
    });

    it("fails a cache miss as an offline miss, without network or writing", async () => {
      const refuseNetwork = vi.fn<typeof fetch>(offlineFetch);
      const client = createGitHubClient({ token: "", cacheDir, fetchFn: refuseNetwork });
      const before = readdirSync(cacheDir);

      await expect(client.getJson(MISSING_PATH, JobsSchema, { cache: true })).rejects.toThrow(
        /^Offline cache miss: https:\/\/api\.github\.com\/repos\/octo\/demo\/actions\/runs\/2\/jobs$/,
      );
      expect(refuseNetwork).toHaveBeenCalledOnce();
      expect(readdirSync(cacheDir)).toEqual(before);
    });

    it("never puts the token in an offline miss's error", async () => {
      const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn: offlineFetch });

      const error: unknown = await client
        .getJson(MISSING_PATH, JobsSchema, { cache: true })
        .catch((e: unknown) => e);

      expect(error).toBeInstanceOf(Error);
      expect((error as Error).message).not.toContain(TOKEN);
    });

    it("refuses an uncached request even when the file exists, because live data can't come from a snapshot", async () => {
      writeFileSync(
        new URL("repos_octo_demo_actions_runs_1_jobs.json", cacheDir),
        JSON.stringify({ total_count: 2 }),
      );
      const client = createGitHubClient({ token: "", cacheDir, fetchFn: offlineFetch });

      await expect(client.getJson(PATH, JobsSchema, { cache: false })).rejects.toThrow(
        /^Offline cache miss: /,
      );
    });
  });
});

describe("createGitHubClient().getText", () => {
  const LOG_PATH = "/repos/octo/demo/actions/jobs/7/logs";
  // Like GitHub's real redirect: another host, with its own credential in the query string.
  const DOWNLOAD_URL =
    "https://results.example.blob.core.windows.net/logs/7.txt?sig=SECRET-SIGNATURE";
  let cacheDir: URL;

  beforeEach(() => {
    cacheDir = pathToFileURL(`${mkdtempSync(join(tmpdir(), "gh-cache-"))}/`);
  });

  afterEach(() => {
    rmSync(cacheDir, { recursive: true, force: true });
  });

  /** GitHub answers 302 to DOWNLOAD_URL; the download host answers with downloadStatus and body. */
  function redirectingFetch(body: string, downloadStatus = 200) {
    return vi.fn<typeof fetch>((input) =>
      Promise.resolve(
        (input instanceof Request ? input.url : input.toString()) === DOWNLOAD_URL
          ? new Response(body, { status: downloadStatus })
          : new Response(null, { status: 302, headers: { location: DOWNLOAD_URL } }),
      ),
    );
  }

  it("follows GitHub's redirect and returns the text, sending the token only to GitHub", async () => {
    const fetchFn = redirectingFetch("line 1\nline 2");
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    const text = await client.getText(LOG_PATH, { cache: false });

    expect(text).toBe("line 1\nline 2");
    expect(fetchFn).toHaveBeenCalledTimes(2);
    const [githubCall, downloadCall] = fetchFn.mock.calls;
    expect(githubCall?.[0]).toBe(`https://api.github.com${LOG_PATH}`);
    expect(githubCall?.[1]?.headers).toMatchObject({ Authorization: `Bearer ${TOKEN}` });
    expect(downloadCall?.[0]).toBe(DOWNLOAD_URL);
    expect(JSON.stringify(downloadCall?.[1] ?? {})).not.toContain(TOKEN);
  });

  it("returns the body directly when GitHub answers without a redirect", async () => {
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(new Response("plain", { status: 200 })),
    );
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    expect(await client.getText(LOG_PATH, { cache: false })).toBe("plain");
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });

  it("caches the text as a .log file and serves it without calling GitHub again", async () => {
    const fetchFn = redirectingFetch("cached log");
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    await client.getText(LOG_PATH, { cache: true });
    const second = await client.getText(LOG_PATH, { cache: true });

    expect(second).toBe("cached log");
    expect(fetchFn).toHaveBeenCalledTimes(2); // GitHub + download, once
    expect(readdirSync(cacheDir)).toEqual(["repos_octo_demo_actions_jobs_7_logs.log"]);
  });

  it("throws when the download fails, naming the path but never the token or signed URL", async () => {
    const client = createGitHubClient({
      token: TOKEN,
      cacheDir,
      fetchFn: redirectingFetch("", 403),
    });

    const error = await client.getText(LOG_PATH, { cache: true }).catch((e: unknown) => e);

    expect(error).toBeInstanceOf(Error);
    const { message } = error as Error;
    expect(message).toContain(LOG_PATH);
    expect(message).toContain("403");
    expect(message).not.toContain(TOKEN);
    expect(message).not.toContain("SECRET-SIGNATURE");
    expect(readdirSync(cacheDir)).toEqual([]);
  });

  it("throws on a redirect with no Location header", async () => {
    const fetchFn = vi.fn<typeof fetch>(() => Promise.resolve(new Response(null, { status: 302 })));
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    await expect(client.getText(LOG_PATH, { cache: false })).rejects.toThrow(/without a Location/);
  });

  it("refuses to follow a redirect back into the API instead of resending the token", async () => {
    const fetchFn = vi.fn<typeof fetch>(() =>
      Promise.resolve(
        new Response(null, {
          status: 301,
          headers: { location: "https://api.github.com/repositories/1/x" },
        }),
      ),
    );
    const client = createGitHubClient({ token: TOKEN, cacheDir, fetchFn });

    await expect(client.getText(LOG_PATH, { cache: false })).rejects.toThrow(/renamed/);
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
  describe("offline", () => {
    it("reads cached text without fetching", async () => {
      writeFileSync(new URL("repos_octo_demo_actions_jobs_7_logs.log", cacheDir), "cached log");
      const refuseNetwork = vi.fn<typeof fetch>(offlineFetch);
      const client = createGitHubClient({ token: "", cacheDir, fetchFn: refuseNetwork });

      expect(await client.getText(LOG_PATH, { cache: true })).toBe("cached log");
      expect(refuseNetwork).not.toHaveBeenCalled();
    });

    it("fails a text cache miss as an offline miss, without network or writing", async () => {
      const refuseNetwork = vi.fn<typeof fetch>(offlineFetch);
      const client = createGitHubClient({ token: "", cacheDir, fetchFn: refuseNetwork });
      const before = readdirSync(cacheDir);

      await expect(
        client.getText("/repos/octo/demo/actions/jobs/8/logs", { cache: true }),
      ).rejects.toThrow(
        /^Offline cache miss: https:\/\/api\.github\.com\/repos\/octo\/demo\/actions\/jobs\/8\/logs$/,
      );
      expect(refuseNetwork).toHaveBeenCalledOnce();
      expect(readdirSync(cacheDir)).toEqual(before);
    });
  });
});
