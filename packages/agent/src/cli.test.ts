import { describe, expect, it } from "vitest";
import { parseTarget } from "./cli.js";

describe("parseTarget", () => {
  it("runs the demo with no flags", () => {
    expect(parseTarget([])).toEqual({ mode: "demo" });
  });

  it("reads a real run, with attempt 1 by default", () => {
    expect(parseTarget(["--repo", "freeCodeCamp/freeCodeCamp", "--run", "48481895858"])).toEqual({
      mode: "ci",
      owner: "freeCodeCamp",
      repo: "freeCodeCamp",
      runId: 48481895858,
      attempt: 1,
    });
  });

  it("reads an explicit attempt and ignores the '--' pnpm passes through", () => {
    expect(
      parseTarget(["--", "--repo", "RocketChat/Rocket.Chat", "--run", "5", "--attempt", "2"]),
    ).toMatchObject({
      owner: "RocketChat",
      repo: "Rocket.Chat",
      runId: 5,
      attempt: 2,
    });
  });

  it.each([
    ["a repo without an owner", ["--repo", "freeCodeCamp", "--run", "1"]],
    ["a repo that could change the API path", ["--repo", "../../user", "--run", "1"]],
    ["a missing run", ["--repo", "a/b"]],
    ["a run that isn't a number", ["--repo", "a/b", "--run", "latest"]],
    ["attempt 0", ["--repo", "a/b", "--run", "1", "--attempt", "0"]],
    ["--attempt alone", ["--attempt", "2"]],
  ])("rejects %s with the usage text", (_, args) => {
    expect(() => parseTarget(args)).toThrow(/Usage:/);
  });

  it("rejects an unknown flag", () => {
    expect(() => parseTarget(["--repos", "a/b"])).toThrow();
  });
});
