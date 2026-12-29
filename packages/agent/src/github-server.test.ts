import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { githubServerConfig } from "./github-server.js";

const REPO = "/home/me/ci-triage-agent";
const AGENT_DIR = join(REPO, "packages", "agent");
const EVIDENCE = "evals/cases/dcblanton78/ci-triage-agent/51976852851-1/evidence";

describe("githubServerConfig", () => {
  it("passes no env when CI_TRIAGE_EVIDENCE_DIR isn't set, so the server runs online", () => {
    expect(githubServerConfig({}, AGENT_DIR)).not.toHaveProperty("env");
  });

  it("resolves a relative evidence folder against INIT_CWD, the folder pnpm was run from", () => {
    const config = githubServerConfig(
      { CI_TRIAGE_EVIDENCE_DIR: EVIDENCE, INIT_CWD: REPO },
      AGENT_DIR,
    );

    expect(config.env).toEqual({ CI_TRIAGE_EVIDENCE_DIR: join(REPO, EVIDENCE) });
  });

  it("falls back to the agent's own cwd when INIT_CWD isn't set", () => {
    const config = githubServerConfig({ CI_TRIAGE_EVIDENCE_DIR: EVIDENCE }, AGENT_DIR);

    expect(config.env).toEqual({ CI_TRIAGE_EVIDENCE_DIR: join(AGENT_DIR, EVIDENCE) });
  });

  it("passes an absolute evidence folder through unchanged", () => {
    const absolute = join(REPO, EVIDENCE);
    const config = githubServerConfig(
      { CI_TRIAGE_EVIDENCE_DIR: absolute, INIT_CWD: "/somewhere/else" },
      AGENT_DIR,
    );

    expect(config.env).toEqual({ CI_TRIAGE_EVIDENCE_DIR: absolute });
  });

  it("passes only the evidence folder on, never the agent's other variables", () => {
    const config = githubServerConfig(
      { CI_TRIAGE_EVIDENCE_DIR: EVIDENCE, INIT_CWD: REPO, ANTHROPIC_API_KEY: "sk-not-real" },
      AGENT_DIR,
    );

    expect(Object.keys(config.env ?? {})).toEqual(["CI_TRIAGE_EVIDENCE_DIR"]);
  });

  it("passes a blank value on unchanged, so the server rejects it with its own message", () => {
    expect(githubServerConfig({ CI_TRIAGE_EVIDENCE_DIR: "  " }, AGENT_DIR).env).toEqual({
      CI_TRIAGE_EVIDENCE_DIR: "  ",
    });
  });
});
