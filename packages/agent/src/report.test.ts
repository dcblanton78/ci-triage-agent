import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { loadReport, ReportSchema } from "./report.js";

function loadFixture(): unknown {
  const url = new URL("../fixtures/playwright-report.json", import.meta.url);
  return JSON.parse(readFileSync(url, "utf8"));
}

describe("ReportSchema", () => {
  it("parses the Playwright JSON fixture", () => {
    const report = ReportSchema.parse(loadFixture());

    // One top-level suite per spec file: password-reset, cart, profile, search.
    expect(report.suites).toHaveLength(4);
    expect(report.suites[0]?.suites?.[0]?.title).toBe("Password reset");
  });

  it("rejects data that doesn't match the report shape", () => {
    const result = ReportSchema.safeParse({ suites: [{ title: 1 }] });

    expect(result.success).toBe(false);
  });
});

describe("loadReport", () => {
  it("loads and validates the fixture from disk", () => {
    const report = loadReport(new URL("../fixtures/playwright-report.json", import.meta.url));

    expect(report.suites).toHaveLength(4);
  });

  it("throws a clear error for a file that isn't a Playwright report", () => {
    const notAReport = new URL("../package.json", import.meta.url);

    expect(() => {
      loadReport(notAReport);
    }).toThrow(/Not a valid Playwright JSON report/);
  });
});
