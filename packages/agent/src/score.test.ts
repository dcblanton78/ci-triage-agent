import { describe, expect, it } from "vitest";
import { FIXTURE_ANSWER_KEY, scoreTriage } from "./score.js";
import type { Category } from "./score.js";
import type { Triage } from "./triage.js";

/** Builds a Triage from [test, category] pairs. Reason and issue draft don't affect the score. */
function makeTriage(answers: [string, Category][]): Triage {
  return {
    failures: answers.map(([test, category]) => ({ test, category, reason: "", issueDraft: "" })),
  };
}

const ALL_CORRECT: [string, Category][] = [
  ["auth/password-reset.spec.ts › Password reset › sends a reset link by email", "environment"],
  ["cart.spec.ts › Cart › applies a percentage promo code to the order total", "product-bug"],
  ["profile.spec.ts › Profile settings › updates the display name", "test-bug"],
  ["search.spec.ts › Product search › filters products by keyword", "flaky"],
];

describe("scoreTriage", () => {
  it("scores a fully correct triage as 4/4 with no mistakes", () => {
    const score = scoreTriage(makeTriage(ALL_CORRECT), FIXTURE_ANSWER_KEY);

    expect(score).toEqual({ correct: 4, total: 4, mistakes: [] });
  });

  it("records a wrong category as a mistake", () => {
    const answers = ALL_CORRECT.map(([test, category]): [string, Category] =>
      test.includes("filters products") ? [test, "product-bug"] : [test, category],
    );

    const score = scoreTriage(makeTriage(answers), FIXTURE_ANSWER_KEY);

    expect(score.correct).toBe(3);
    expect(score.mistakes).toEqual([
      { test: "filters products by keyword", expected: "flaky", actual: "product-bug" },
    ]);
  });

  it("records a test Claude left out as missing", () => {
    const answers = ALL_CORRECT.filter(([test]) => !test.includes("updates the display name"));

    const score = scoreTriage(makeTriage(answers), FIXTURE_ANSWER_KEY);

    expect(score.correct).toBe(3);
    expect(score.mistakes).toEqual([
      { test: "updates the display name", expected: "test-bug", actual: "missing" },
    ]);
  });

  it("matches on the test title even when Claude formats the path differently", () => {
    const answers = ALL_CORRECT.map(([test, category]): [string, Category] => [
      test.replaceAll(" › ", " > "),
      category,
    ]);

    expect(scoreTriage(makeTriage(answers), FIXTURE_ANSWER_KEY).correct).toBe(4);
  });

  it("ignores extra answers that aren't in the answer key", () => {
    const answers: [string, Category][] = [
      ...ALL_CORRECT,
      ["checkout.spec.ts › pays by card", "product-bug"],
    ];

    expect(scoreTriage(makeTriage(answers), FIXTURE_ANSWER_KEY)).toEqual({
      correct: 4,
      total: 4,
      mistakes: [],
    });
  });
});
