import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { collectAllSpecTitles, collectFailures, collectSpecTitles } from "./failures.js";
import { ReportSchema } from "./report.js";
import type { PlaywrightTest, Report, Spec, Suite, TestResult } from "./report.js";

function loadFixture(): unknown {
  const url = new URL("../fixtures/playwright-report.json", import.meta.url);
  return JSON.parse(readFileSync(url, "utf8"));
}

function makeSpec(title: string, tests: PlaywrightTest[] = []): Spec {
  return { title, file: "example.spec.ts", line: 1, tests };
}

function makeTest(status: PlaywrightTest["status"], results: TestResult[] = []): PlaywrightTest {
  return { projectName: "chromium", status, results };
}

function makeResult(retry: number, status: TestResult["status"], message?: string): TestResult {
  const result: TestResult = { retry, status, stdout: [], stderr: [] };
  if (message !== undefined) {
    result.error = { message };
  }
  return result;
}

describe("collectAllSpecTitles", () => {
  it("collects every spec title in the fixture", () => {
    const report = ReportSchema.parse(loadFixture());
    const titles = collectAllSpecTitles(report);

    expect(titles).toHaveLength(7);
    expect(titles).toContain("updates the display name");
  });
});

describe("collectSpecTitles", () => {
  it("finds specs at every level of nesting", () => {
    const suite: Suite = {
      title: "checkout.spec.ts",
      specs: [makeSpec("top level")],
      suites: [
        {
          title: "Checkout",
          specs: [makeSpec("one level down")],
          suites: [{ title: "with a coupon", specs: [makeSpec("two levels down")] }],
        },
      ],
    };

    expect(collectSpecTitles(suite)).toEqual(["top level", "one level down", "two levels down"]);
  });
});

describe("collectFailures", () => {
  it("finds the four planted failures in the fixture, in report order", () => {
    const failures = collectFailures(ReportSchema.parse(loadFixture()));

    expect(failures.map((f) => [f.titlePath, f.status])).toEqual([
      [
        ["auth/password-reset.spec.ts", "Password reset", "sends a reset link by email"],
        "unexpected",
      ],
      [
        ["cart.spec.ts", "Cart", "applies a percentage promo code to the order total"],
        "unexpected",
      ],
      [["profile.spec.ts", "Profile settings", "updates the display name"], "unexpected"],
      [["search.spec.ts", "Product search", "filters products by keyword"], "flaky"],
    ]);
  });

  it("records the flaky test as failed, then passed", () => {
    const failures = collectFailures(ReportSchema.parse(loadFixture()));
    const flaky = failures.find((f) => f.status === "flaky");

    expect(flaky?.attempts).toMatchObject([
      { retry: 0, status: "failed" },
      { retry: 1, status: "passed", error: null },
    ]);
  });

  it("strips terminal colour codes from every error message", () => {
    const failures = collectFailures(ReportSchema.parse(loadFixture()));
    const errors = failures
      .flatMap((f) => f.attempts.map((a) => a.error))
      .filter((e) => e !== null);

    expect(errors.length).toBeGreaterThan(0);
    for (const error of errors) {
      expect(error).not.toContain("\u001b");
    }
  });

  it("skips passing and skipped tests and builds nested title paths", () => {
    const report: Report = {
      suites: [
        {
          title: "checkout.spec.ts",
          specs: [makeSpec("passes", [makeTest("expected")])],
          suites: [
            {
              title: "Checkout",
              specs: [
                makeSpec("fails", [makeTest("unexpected")]),
                makeSpec("is skipped", [makeTest("skipped")]),
              ],
              suites: [
                { title: "with a coupon", specs: [makeSpec("is flaky", [makeTest("flaky")])] },
              ],
            },
          ],
        },
      ],
    };

    expect(collectFailures(report).map((f) => f.titlePath)).toEqual([
      ["checkout.spec.ts", "Checkout", "fails"],
      ["checkout.spec.ts", "Checkout", "with a coupon", "is flaky"],
    ]);
  });

  it("builds a complete failure with clean attempts", () => {
    const report: Report = {
      suites: [
        {
          title: "checkout.spec.ts",
          specs: [
            makeSpec("is flaky", [
              makeTest("flaky", [
                makeResult(0, "failed", "\u001b[31mError: boom\u001b[39m"),
                makeResult(1, "passed"),
              ]),
            ]),
          ],
        },
      ],
    };

    expect(collectFailures(report)).toEqual([
      {
        titlePath: ["checkout.spec.ts", "is flaky"],
        file: "example.spec.ts",
        line: 1,
        projectName: "chromium",
        status: "flaky",
        attempts: [
          { retry: 0, status: "failed", error: "Error: boom" },
          { retry: 1, status: "passed", error: null },
        ],
      },
    ]);
  });
});
