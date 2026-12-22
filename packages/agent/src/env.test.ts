import { describe, expect, it } from "vitest";
import { assertApiKeySource, assertRequiredEnv } from "./env.js";

describe("assertApiKeySource", () => {
  it("accepts ANTHROPIC_API_KEY", () => {
    expect(() => {
      assertApiKeySource("ANTHROPIC_API_KEY");
    }).not.toThrow();
  });
  it("throws for 'none' and names it", () => {
    expect(() => {
      assertApiKeySource("none");
    }).toThrow(/got 'none'/);
  });
  it("throws for any other source, not just 'none'", () => {
    expect(() => {
      assertApiKeySource("apiKeyHelper");
    }).toThrow(/got 'apiKeyHelper'/);
  });
});

describe("assertRequiredEnv", () => {
  it("throws when ANTHROPIC_API_KEY is missing", () => {
    expect(() => {
      assertRequiredEnv({});
    }).toThrow(/ANTHROPIC_API_KEY/);
  });
  it("throws when ANTHROPIC_API_KEY is empty", () => {
    expect(() => {
      assertRequiredEnv({ ANTHROPIC_API_KEY: "" });
    }).toThrow(/ANTHROPIC_API_KEY/);
  });
  it("throws when ANTHROPIC_API_KEY is only whitespace", () => {
    expect(() => {
      assertRequiredEnv({ ANTHROPIC_API_KEY: "   " });
    }).toThrow(/ANTHROPIC_API_KEY/);
  });
  it("accepts a non-empty ANTHROPIC_API_KEY", () => {
    expect(() => {
      assertRequiredEnv({ ANTHROPIC_API_KEY: "sk-ant-test" });
    }).not.toThrow();
  });
});
