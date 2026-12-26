import { describe, expect, it } from "vitest";
import { AnswerKeySchema } from "./answer-key.js";

const runAttempt = { owner: "freeCodeCamp", repo: "freeCodeCamp", runId: 1, attempt: 1 };

function key(overrides: Record<string, unknown> = {}): unknown {
  return {
    runAttempt,
    source: "real",
    labels: [{ failure: "a.spec.ts › does a thing", kind: "test", category: "flaky" }],
    excluded: [],
    ...overrides,
  };
}

describe("AnswerKeySchema", () => {
  it("accepts a Label with a hindsight note, and an exclusion with a reason", () => {
    const result = AnswerKeySchema.safeParse(
      key({
        labels: [
          { failure: "Lint", kind: "job", category: "test-bug", note: "Fixed in a later commit" },
        ],
        excluded: [
          { failure: "a.spec.ts › b", kind: "test", reason: "Log truncated before the error" },
        ],
      }),
    );
    expect(result.success).toBe(true);
  });

  it("rejects a Category that isn't one of the four", () => {
    const labels = [{ failure: "a", kind: "test", category: "infra" }];
    expect(AnswerKeySchema.safeParse(key({ labels })).success).toBe(false);
  });

  it("rejects an exclusion with no reason", () => {
    const excluded = [{ failure: "b", kind: "test", reason: " " }];
    expect(AnswerKeySchema.safeParse(key({ excluded })).success).toBe(false);
  });

  it("rejects a Failure that is both labeled and excluded", () => {
    const result = AnswerKeySchema.safeParse(
      key({
        labels: [{ failure: "a", kind: "test", category: "flaky" }],
        excluded: [{ failure: "a", kind: "test", reason: "unclear" }],
      }),
    );
    expect(result.success).toBe(false);
  });

  it("allows a Test Failure and a Job Failure with the same name", () => {
    const labels = [
      { failure: "build", kind: "test", category: "product-bug" },
      { failure: "build", kind: "job", category: "environment" },
    ];
    expect(AnswerKeySchema.safeParse(key({ labels })).success).toBe(true);
  });

  it("rejects fields it doesn't know, such as a misspelt note", () => {
    const labels = [{ failure: "a", kind: "test", category: "flaky", notes: "typo" }];
    expect(AnswerKeySchema.safeParse(key({ labels })).success).toBe(false);
  });
});
