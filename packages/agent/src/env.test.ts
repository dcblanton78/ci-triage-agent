import { describe, expect, it } from "vitest";
import { assertRequiredEnv } from "./env.js";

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
