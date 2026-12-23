import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { extractLogExcerpt } from "./logs.js";

/** Real freeCodeCamp job logs, saved from GitHub. */
function fixture(name: string): string {
  return readFileSync(new URL(`../fixtures/logs/${name}`, import.meta.url), "utf8");
}

const breadcrumb = fixture("playwright-breadcrumb.log");
const mongodb = fixture("setup-mongodb.log");

describe("extractLogExcerpt", () => {
  // Rule 1: already passes. GitHub's timestamps have 7 digits after the seconds. Programs can
  // print their own timestamps too (freeCodeCamp's seed script does); those are output, so they stay.
  it("strips GitHub's timestamp from every line", () => {
    for (const excerpt of [extractLogExcerpt(breadcrumb), extractLogExcerpt(mongodb)]) {
      expect(excerpt).not.toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{7}Z /m);
    }
  });

  // Rules 2 and 3: the tests ran, so start at Playwright's output and stop at ##[error].
  it("keeps Playwright's output when the tests ran", () => {
    const excerpt = extractLogExcerpt(breadcrumb);
    expect(excerpt.startsWith("Running 286 tests using 3 workers")).toBe(true);
    expect(excerpt).toContain("bread-crumb.spec.ts");
    expect(excerpt).toContain("2 failed");
    expect(excerpt).not.toContain("##[error]");
  });

  // Rules 2 and 3: the job failed before any tests, so keep the lines just before ##[error].
  it("keeps the lines before the failure when no tests ran", () => {
    const excerpt = extractLogExcerpt(mongodb);
    expect(excerpt).toContain("failed to fetch oauth token");
    expect(excerpt).not.toContain("Post job cleanup");
    expect(excerpt.split("\n").length).toBeLessThanOrEqual(30);
  });

  // Rule 4
  it("cuts long excerpts and says how much it cut", () => {
    const excerpt = extractLogExcerpt(breadcrumb, 500);
    expect(excerpt).toMatch(/\[truncated: \d+ more characters\]$/);
    expect(excerpt.length).toBeLessThan(600);
  });

  it("leaves short excerpts whole", () => {
    expect(extractLogExcerpt(mongodb)).not.toContain("[truncated");
  });
});
