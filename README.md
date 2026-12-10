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

| Part       | Path                          | What it does                                                                              |
| ---------- | ----------------------------- | ----------------------------------------------------------------------------------------- |
| Demo app   | `apps/demo-app`               | Small web app with deliberately flaky Playwright tests (eval ground truth)                |
| MCP server | `packages/mcp-github-actions` | Read-only tools: list workflow runs, get failed jobs, fetch logs and report artifacts     |
| Agent      | `packages/agent`              | TypeScript agent on the Claude Agent SDK that classifies each failure and drafts an issue |
| Evals      | `evals`                       | Labeled failures, scorers per category, CI gate                                           |

Real failure data comes from public CI runs of open-source projects, starting with [freeCodeCamp](https://github.com/freeCodeCamp/freeCodeCamp) and [Cal.com](https://github.com/calcom/cal.com).

## Triage categories

`product-bug` · `test-bug` · `environment` · `flaky`

## Status

- [ ] Agent loop reading a Playwright JSON report
- [ ] GitHub Actions MCP server (read-only)
- [ ] Triage agent end to end
- [ ] OpenTelemetry tracing
- [ ] Labeled eval set
- [ ] Eval scorers and CI gate
- [ ] Tool gateway with allowlist and audit log

See [docs/plan.md](docs/plan.md) for the full plan.

## Setup

Copy `.env.example` to `.env` and fill in the values. Setup steps will be added as each part lands.
