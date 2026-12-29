import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { pathToFileURL } from "node:url";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { evidenceCacheDir } from "./evidence.js";

describe("evidenceCacheDir", () => {
  let root: string;

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), "evidence-"));
    mkdirSync(join(root, "case", "evidence"), { recursive: true });
    writeFileSync(join(root, "case", "answer-key.json"), "{}");
  });

  afterEach(() => {
    rmSync(root, { recursive: true, force: true });
  });

  it("returns an absolute folder as a directory URL, with the trailing slash", () => {
    const url = evidenceCacheDir(join(root, "case", "evidence"));

    expect(url.href).toBe(pathToFileURL(join(root, "case", "evidence")).href + "/");
    expect(new URL("jobs.json", url).href).toBe(
      pathToFileURL(join(root, "case", "evidence", "jobs.json")).href,
    );
  });

  it("keeps a single trailing slash when the value already has one", () => {
    expect(evidenceCacheDir(join(root, "case", "evidence") + "/").href).toMatch(/\/evidence\/$/);
  });

  it("resolves a relative folder against the given cwd", () => {
    expect(evidenceCacheDir("case/evidence", root).href).toBe(
      pathToFileURL(join(root, "case", "evidence")).href + "/",
    );
  });

  it("rejects an empty or blank value", () => {
    expect(() => evidenceCacheDir("  ")).toThrow(/CI_TRIAGE_EVIDENCE_DIR is set but empty/);
  });

  it("rejects a folder that doesn't exist, naming the full path", () => {
    expect(() => evidenceCacheDir("case/evidnce", root)).toThrow(
      `CI_TRIAGE_EVIDENCE_DIR points at a folder that doesn't exist: ${join(root, "case", "evidnce")}`,
    );
  });

  it("rejects a file", () => {
    expect(() => evidenceCacheDir("case/answer-key.json", root)).toThrow(/a file, not a folder/);
  });
});
