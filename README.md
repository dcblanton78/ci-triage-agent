# ci-triage-agent

An AI agent that triages failed Playwright runs in CI, built the way production agents should be: traced end to end, measured with evals, and limited to the tools it is allowed to use.

> Work in progress. Built in public, December 2026 – January 2027.

## Why

Most test failures in CI get the same manual triage: open the run, read the logs, decide whether it's a product bug, a test bug, an environment problem or a flaky test, then file or ignore. This project hands that first pass to an agent and asks the questions QA has always asked about any system:

- **Can we measure it?** Evals against a labeled set of real failures
- **Will we know when it fails?** A CI gate that blocks prompt or model changes that lower accuracy
- **Can we explain what happened?** OpenTelemetry traces from agent to model call to tool call
- **What is it allowed to touch?** Read-only MCP tools behind an allowlist

## How it works

| Part          | Path                          | What it does                                                                                                                                                                                        |
| ------------- | ----------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Demo app      | `apps/demo-app`               | Small web app with one planted Playwright failure per triage category (eval ground truth)                                                                                                           |
| Agent         | `packages/agent`              | TypeScript agent on the Claude Agent SDK that classifies each failure and drafts an issue: scored against an answer key on the demo app, or run on a real GitHub Actions run through the MCP server |
| MCP server    | `packages/mcp-github-actions` | Read-only tools: list failed workflow runs, get a run's failed jobs, and get the useful part of a failed job's log                                                                                  |
| Report parser | `packages/playwright-report`  | Loads and validates Playwright JSON reports, shared by the agent and the MCP server                                                                                                                 |
| Collector     | `scripts/collect-failures.sh` | Saves failed public CI runs (jobs, logs, reports) to a local cache every day, before GitHub deletes them                                                                                            |
| Evals         | `evals`                       | Planned: labeled real failures, scorers per category, CI gate                                                                                                                                       |

Real failure data comes from public CI runs of open-source projects, starting with [freeCodeCamp](https://github.com/freeCodeCamp/freeCodeCamp) and [Rocket.Chat](https://github.com/RocketChat/Rocket.Chat).

## Triage categories

`product-bug` · `test-bug` · `environment` · `flaky`

## Status

- [x] Agent loop reading a Playwright JSON report, scored against the demo app's answer key
- [x] GitHub Actions MCP server (read-only): failed runs, failed jobs and job logs (report artifacts later)
- [x] Triage agent end to end on real CI failures, limited to an allowlist of two read-only tools
- [ ] OpenTelemetry tracing
- [ ] Labeled eval set
- [ ] Eval scorers and CI gate
- [ ] Tool gateway with allowlist and audit log

See [docs/plan.md](docs/plan.md) for the full plan.

## Setup

Copy `.env.example` to `.env` and fill in the values, then install with `pnpm install`.

Run the agent from a plain terminal. Inside Claude Code, the SDK uses Claude Code's own login instead of `ANTHROPIC_API_KEY`, and the agent stops before any model call.

```sh
# The demo app's report, scored against its answer key
pnpm --filter @ci-triage/agent start

# One real GitHub Actions run; the result is saved to .cache/triage/
pnpm --filter @ci-triage/agent start -- --repo freeCodeCamp/freeCodeCamp --run 48481895858
```

To save recent failed CI runs into `.cache/github/` (needs the [GitHub CLI](https://cli.github.com/), logged in):

```sh
scripts/collect-failures.sh      # the last 2 days
scripts/collect-failures.sh 7    # the last 7 days
```
