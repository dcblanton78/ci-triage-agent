import { describe, expect, it } from "vitest";
import {
  failureKey,
  fixtureAnswerKey,
  scoreTriage,
  summarizeEvalSet,
  type AnswerKey,
  type Category,
  type Score,
} from "./score.js";
import type { Triage } from "./triage.js";

/** Builds a Triage from [test, category] pairs. Reason and issue draft don't affect the score. */
function makeTriage(answers: [string, Category][]): Triage {
  return {
    failures: answers.map(([test, category]) => ({ test, category, reason: "", issueDraft: "" })),
  };
}

const RESET = "auth/password-reset.spec.ts › Password reset › sends a reset link by email";
const PROMO = "cart.spec.ts › Cart › applies a percentage promo code to the order total";
const PROFILE = "profile.spec.ts › Profile settings › updates the display name";
const SEARCH = "search.spec.ts › Product search › filters products by keyword";

const ALL_CORRECT: [string, Category][] = [
  [RESET, "environment"],
  [PROMO, "product-bug"],
  [PROFILE, "test-bug"],
  [SEARCH, "flaky"],
];

const KEY: AnswerKey = {
  labels: ALL_CORRECT.map(([failure, category]) => ({ failure, category })),
  excluded: [],
};

describe("failureKey", () => {
  it("drops :line:col after a spec file, wherever it is in the path", () => {
    expect(
      failureKey(
        "[chromium] › bread-crumb.spec.ts:16:3 › Challenge Breadcrumb Tests › should display correctly",
      ),
    ).toBe(
      "[chromium] › bread-crumb.spec.ts › Challenge Breadcrumb Tests › should display correctly",
    );
    expect(failureKey("a.spec.tsx:176 › renders")).toBe("a.spec.tsx › renders");
  });

  it("leaves numbers that aren't a spec file's line and column alone", () => {
    expect(failureKey("Run Playwright Tests (shard 1:4)")).toBe("Run Playwright Tests (shard 1:4)");
    expect(failureKey("cart.spec.ts › applies 10:1 odds")).toBe("cart.spec.ts › applies 10:1 odds");
  });
});

describe("scoreTriage", () => {
  it("scores a fully correct triage as 4/4, with every Category's tally full", () => {
    const score = scoreTriage(makeTriage(ALL_CORRECT), KEY);

    expect(score).toMatchObject({
      correct: 4,
      total: 4,
      mistakes: [],
      invented: [],
      duplicates: [],
    });
    expect(score.byCategory).toEqual({
      "product-bug": { correct: 1, total: 1 },
      "test-bug": { correct: 1, total: 1 },
      environment: { correct: 1, total: 1 },
      flaky: { correct: 1, total: 1 },
    });
  });

  it("records a wrong Category as a mistake, against the Label's Category", () => {
    const answers = ALL_CORRECT.map(([test, c]): [string, Category] =>
      test === SEARCH ? [test, "test-bug"] : [test, c],
    );

    const score = scoreTriage(makeTriage(answers), KEY);

    expect(score.correct).toBe(3);
    expect(score.mistakes).toEqual([{ test: SEARCH, expected: "flaky", actual: "test-bug" }]);
    expect(score.byCategory.flaky).toEqual({ correct: 0, total: 1 });
    expect(score.byCategory["test-bug"]).toEqual({ correct: 1, total: 1 });
  });

  it("records a Failure Claude left out as missing", () => {
    const score = scoreTriage(makeTriage(ALL_CORRECT.filter(([t]) => t !== PROFILE)), KEY);

    expect(score.mistakes).toEqual([{ test: PROFILE, expected: "test-bug", actual: "missing" }]);
  });

  it("matches exactly: a title that only contains the Label's title is invented, not a match", () => {
    const key: AnswerKey = { labels: [{ failure: PROFILE, category: "test-bug" }], excluded: [] };
    const twice = `${PROFILE} twice`;

    const score = scoreTriage(makeTriage([[twice, "test-bug"]]), key);

    expect(score.mistakes).toEqual([{ test: PROFILE, expected: "test-bug", actual: "missing" }]);
    expect(score.invented).toEqual([twice]);
  });

  it("doesn't match a path written with a different separator", () => {
    const answers = ALL_CORRECT.map(([t, c]): [string, Category] => [
      t.replaceAll(" › ", " > "),
      c,
    ]);

    expect(scoreTriage(makeTriage(answers), KEY).correct).toBe(0);
  });

  it("matches an answer that kept the log's :line:col", () => {
    const key: AnswerKey = {
      labels: [{ failure: "[chromium] › a.spec.ts › Suite › works", category: "product-bug" }],
      excluded: [],
    };

    const score = scoreTriage(
      makeTriage([["[chromium] › a.spec.ts:12:5 › Suite › works", "product-bug"]]),
      key,
    );

    expect(score).toMatchObject({ correct: 1, total: 1, invented: [] });
  });

  it("matches a Job Failure by its job name", () => {
    const key: AnswerKey = { labels: [{ failure: "Lint", category: "test-bug" }], excluded: [] };

    expect(scoreTriage(makeTriage([["Lint", "test-bug"]]), key).correct).toBe(1);
  });

  it("ignores answers for excluded Failures: not scored, not invented", () => {
    const key: AnswerKey = {
      labels: KEY.labels,
      excluded: [{ failure: "checkout.spec.ts › pays by card" }],
    };
    const answers: [string, Category][] = [
      ...ALL_CORRECT,
      ["checkout.spec.ts › pays by card", "product-bug"],
    ];

    expect(scoreTriage(makeTriage(answers), key)).toMatchObject({
      correct: 4,
      total: 4,
      invented: [],
    });
  });

  it("counts invented answers separately, without changing accuracy", () => {
    const answers: [string, Category][] = [
      ...ALL_CORRECT,
      ["checkout.spec.ts › pays by card", "product-bug"],
    ];

    expect(scoreTriage(makeTriage(answers), KEY)).toMatchObject({
      correct: 4,
      total: 4,
      invented: ["checkout.spec.ts › pays by card"],
    });
  });

  it("counts a second answer for one Failure as a duplicate, and scores it right only if both are right", () => {
    const agree = scoreTriage(makeTriage([...ALL_CORRECT, [SEARCH, "flaky"]]), KEY);
    expect(agree).toMatchObject({ correct: 4, duplicates: [SEARCH] });

    const disagree = scoreTriage(makeTriage([...ALL_CORRECT, [SEARCH, "environment"]]), KEY);
    expect(disagree).toMatchObject({ correct: 3, duplicates: [SEARCH] });
    expect(disagree.mistakes).toEqual([{ test: SEARCH, expected: "flaky", actual: "environment" }]);
  });

  it("scores a Run Attempt whose Failures are all excluded as 0/0", () => {
    const key: AnswerKey = { labels: [], excluded: [{ failure: SEARCH }] };

    expect(scoreTriage(makeTriage([[SEARCH, "flaky"]]), key)).toMatchObject({
      correct: 0,
      total: 0,
    });
  });
});

describe("summarizeEvalSet", () => {
  const right = scoreTriage(makeTriage(ALL_CORRECT), KEY);
  const oneWrong = scoreTriage(
    makeTriage([
      ...ALL_CORRECT.filter(([t]) => t !== PROMO),
      [PROMO, "test-bug"],
      ["made-up.spec.ts › x", "flaky"],
    ]),
    KEY,
  );

  it("totals overall, per source and per Category", () => {
    const summary = summarizeEvalSet([
      { source: "planted", score: right },
      { source: "real", score: oneWrong },
    ]);

    expect(summary.overall).toMatchObject({ correct: 7, total: 8, invented: 1, duplicates: 0 });
    expect(summary.overall.byCategory["product-bug"]).toEqual({ correct: 1, total: 2 });
    expect(summary.bySource.planted).toMatchObject({ correct: 4, total: 4, invented: 0 });
    expect(summary.bySource.real).toMatchObject({ correct: 3, total: 4, invented: 1 });
    expect(summary.bySource.real.byCategory["product-bug"]).toEqual({ correct: 0, total: 1 });
  });

  it("gives an empty source zero totals rather than leaving it out", () => {
    const summary = summarizeEvalSet([{ source: "planted", score: right }]);

    expect(summary.bySource.real).toMatchObject({ correct: 0, total: 0 });
  });
});

describe("fixtureAnswerKey", () => {
  it("labels each planted test that failed this run, by its full title path", () => {
    const key = fixtureAnswerKey([RESET, SEARCH, "other.spec.ts › Other › not planted"]);

    expect(key).toEqual({
      labels: [
        { failure: RESET, category: "environment" },
        { failure: SEARCH, category: "flaky" },
      ],
      excluded: [],
    });
  });

  it("scores the demo run as before when all four planted tests failed", () => {
    const score: Score = scoreTriage(
      makeTriage(ALL_CORRECT),
      fixtureAnswerKey(ALL_CORRECT.map(([t]) => t)),
    );

    expect(score).toMatchObject({ correct: 4, total: 4, mistakes: [] });
  });
});
