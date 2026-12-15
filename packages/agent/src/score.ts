import type { Triage } from "./triage.js";

/** One of the four category names, taken from the schema so it can't drift. */
export type Category = Triage["failures"][number]["category"];

/** Maps each failing test's own title to the category it should get. */
export type AnswerKey = Readonly<Record<string, Category>>;

/** A test Claude got wrong, or left out ("missing"). */
export interface Mistake {
  test: string;
  expected: Category;
  actual: Category | "missing";
}

export interface Score {
  correct: number;
  total: number;
  mistakes: Mistake[];
}

/** The ground truth for packages/playwright-report/fixtures/playwright-report.json: one planted failure per category. */
export const FIXTURE_ANSWER_KEY: AnswerKey = {
  "sends a reset link by email": "environment",
  "applies a percentage promo code to the order total": "product-bug",
  "updates the display name": "test-bug",
  "filters products by keyword": "flaky",
};

/**
 * Compares Claude's triage with the answer key, counting only the tests that
 * actually failed in this run. `failedTests` holds each failure's full title path.
 */
export function scoreTriage(
  triage: Triage,
  answerKey: AnswerKey,
  failedTests: readonly string[],
): Score {
  const mistakes: Mistake[] = [];
  const scored = Object.entries(answerKey).filter(([test]) =>
    failedTests.some((name) => name.includes(test)),
  );

  for (const [test, expected] of scored) {
    const answer = triage.failures.find((failure) => failure.test.includes(test));
    const actual = answer?.category ?? "missing";
    if (actual !== expected) {
      mistakes.push({ test, expected, actual });
    }
  }

  const total = scored.length;
  return { correct: total - mistakes.length, total, mistakes };
}
