import type { Triage } from "./triage.js";
import { CATEGORIES } from "./triage.js";

/** One of the four category names, taken from the schema so it can't drift. */
export type Category = Triage["failures"][number]["category"];

/** Where an Eval Case's Failures come from. See GLOSSARY.md. */
export const SOURCES = ["planted", "real"] as const;
export type Source = (typeof SOURCES)[number];

/**
 * The Labels for one Run Attempt, plus the Failures left out because the Evidence
 * can't decide them. Mirrors evals/cases/.../answer-key.json, keeping only what scoring needs.
 */
export interface AnswerKey {
  labels: readonly { failure: string; category: Category }[];
  excluded: readonly { failure: string }[];
}

/** A Failure Claude got wrong, or left out ("missing"). */
export interface Mistake {
  test: string;
  expected: Category;
  actual: Category | "missing";
}

export interface Tally {
  correct: number;
  total: number;
}

export interface Score extends Tally {
  mistakes: Mistake[];
  /** Answers for a Failure that isn't in the Answer Key, labeled or excluded. Not part of accuracy. */
  invented: string[];
  /** Extra answers for a Failure that already had one. Not part of accuracy. */
  duplicates: string[];
  /** Accuracy for the Failures of each Category, by their Label. */
  byCategory: Record<Category, Tally>;
}

/**
 * The key a Failure is matched by: a test's title path, or a job's name, with any
 * ":line:col" after a spec file dropped. Line numbers change whenever a spec is edited,
 * so Answer Keys leave them out, and the agent sometimes copies them from a log.
 *   "[chromium] › a.spec.ts:16:3 › Suite › test" → "[chromium] › a.spec.ts › Suite › test"
 */
export function failureKey(name: string): string {
  return name.replaceAll(/(\.[cm]?[jt]sx?):\d+(?::\d+)?(?=\s|$)/g, "$1").trim();
}

function emptyByCategory(): Record<Category, Tally> {
  return Object.fromEntries(CATEGORIES.map((c) => [c, { correct: 0, total: 0 }])) as Record<
    Category,
    Tally
  >;
}

/**
 * Compares Claude's triage of one Run Attempt with its Answer Key. Matching is exact on
 * failureKey(). A labeled Failure counts as correct only if every answer for it has the
 * right Category. Answers for excluded Failures are ignored.
 */
export function scoreTriage(triage: Triage, answerKey: AnswerKey): Score {
  const answersByKey = new Map<string, Category[]>();
  for (const { test, category } of triage.failures) {
    const key = failureKey(test);
    answersByKey.set(key, [...(answersByKey.get(key) ?? []), category]);
  }

  const known = new Set([
    ...answerKey.labels.map((label) => failureKey(label.failure)),
    ...answerKey.excluded.map((excluded) => failureKey(excluded.failure)),
  ]);

  const mistakes: Mistake[] = [];
  const byCategory = emptyByCategory();
  for (const { failure, category: expected } of answerKey.labels) {
    const answers = answersByKey.get(failureKey(failure)) ?? [];
    const tally = byCategory[expected];
    tally.total += 1;

    const wrong = answers.find((answer) => answer !== expected);
    if (answers.length === 0) {
      mistakes.push({ test: failure, expected, actual: "missing" });
    } else if (wrong) {
      mistakes.push({ test: failure, expected, actual: wrong });
    } else {
      tally.correct += 1;
    }
  }

  const invented: string[] = [];
  const duplicates: string[] = [];
  for (const [key, answers] of answersByKey) {
    if (!known.has(key)) {
      invented.push(key);
    } else if (answers.length > 1) {
      duplicates.push(...Array<string>(answers.length - 1).fill(key));
    }
  }

  const total = answerKey.labels.length;
  return { correct: total - mistakes.length, total, mistakes, invented, duplicates, byCategory };
}

export interface ScoredCase {
  source: Source;
  score: Score;
}

export interface Summary extends Tally {
  byCategory: Record<Category, Tally>;
  invented: number;
  duplicates: number;
}

function summarize(scores: readonly Score[]): Summary {
  const byCategory = emptyByCategory();
  for (const score of scores) {
    for (const category of CATEGORIES) {
      byCategory[category].correct += score.byCategory[category].correct;
      byCategory[category].total += score.byCategory[category].total;
    }
  }
  const sum = (pick: (score: Score) => number): number =>
    scores.reduce((total, score) => total + pick(score), 0);
  return {
    correct: sum((s) => s.correct),
    total: sum((s) => s.total),
    byCategory,
    invented: sum((s) => s.invented.length),
    duplicates: sum((s) => s.duplicates.length),
  };
}

/**
 * Totals the scores of many Eval Cases, overall and per source. Planted and Real Failures
 * measure different things, so a combined number alone could hide weak results on real ones.
 */
export function summarizeEvalSet(cases: readonly ScoredCase[]): {
  overall: Summary;
  bySource: Record<Source, Summary>;
} {
  const of = (source: Source): Score[] =>
    cases.filter((c) => c.source === source).map((c) => c.score);
  return {
    overall: summarize(cases.map((c) => c.score)),
    bySource: { planted: summarize(of("planted")), real: summarize(of("real")) },
  };
}

/** The demo app's planted failures, by test title: one per Category. Replaced by frozen Eval Cases in #4. */
export const FIXTURE_ANSWER_KEY: Readonly<Record<string, Category>> = {
  "sends a reset link by email": "environment",
  "applies a percentage promo code to the order total": "product-bug",
  "updates the display name": "test-bug",
  "filters products by keyword": "flaky",
};

/**
 * Builds the demo run's Answer Key from the title paths of the tests that failed in it:
 * a planted test gets a Label only when it failed this time. Its title must match exactly.
 */
export function fixtureAnswerKey(failedTests: readonly string[]): AnswerKey {
  const labels = failedTests.flatMap((path) => {
    const category = FIXTURE_ANSWER_KEY[path.split(" › ").at(-1) ?? ""];
    return category ? [{ failure: path, category }] : [];
  });
  return { labels, excluded: [] };
}
