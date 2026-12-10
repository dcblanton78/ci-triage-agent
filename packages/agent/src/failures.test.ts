import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { collectAllSpecTitles, collectSpecTitles } from "./failures.js";
import { ReportSchema } from "./report.js";
import type { Spec, Suite } from "./report.js";

function loadFixture(): unknown {
  const url = new URL("../fixtures/playwright-report.json", import.meta.url);
  return JSON.parse(readFileSync(url, "utf8"));
}

function makeSpec(title: string): Spec {
  return { title, file: "example.spec.ts", line: 1, tests: [] };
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
