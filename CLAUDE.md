# CLAUDE.md

Context for Claude Code sessions in this repo.

## What this is

A learning project, built in public, that also serves as a portfolio piece. The goal is for Clay to be able to explain every design decision in an interview. The plan and milestones are in `docs/plan.md`.

## Ground rules for Claude Code

- **Clay writes the core by hand.** Do not write the agent loop in `packages/agent` or the tool handlers in `packages/mcp-github-actions` unless explicitly asked. For those, act as a reviewer and tutor: explain concepts, point to docs, review code Clay wrote, suggest tests.
- **Fair game to generate:** scaffolding, configs, the demo app, test fixtures, CI workflows, tracing setup, eval harness plumbing, README updates.
- **Ask before assuming.** When debugging, ask for the code or output you need instead of guessing.
- **Explain the why** briefly when introducing a new pattern or library.

## Conventions

- TypeScript (strict), ES modules, Node LTS
- pnpm workspaces: `apps/*`, `packages/*`, `evals`
- Playwright conventions for all browser tests: web-first assertions, no fixed waits, role-based locators
- Vitest for unit tests
- Production-quality code: typed boundaries, explicit error handling, no `any`

## Constraints

- **MCP tools are read-only.** No tool may create, modify or delete anything on GitHub. The agent drafts issues as text; it never files them.
- **Cache everything fetched from GitHub** under `.cache/` (gitignored), because artifacts expire. The cache is for collecting; the Eval Set is for keeping: each Eval Case's evidence is a snapshot committed under `evals/` (see `docs/adr/0003-eval-evidence-is-committed.md`).
- **Secrets only via `.env`** (`GITHUB_TOKEN`, `ANTHROPIC_API_KEY`). Never commit them or print them in logs or traces.
- **Public data only.** No code, data or details from any employer or client.

## Triage categories

`product-bug` · `test-bug` · `environment` · `flaky`. Keep these names stable; the eval set and scorers depend on them.

## Agent skills

### Issue tracker

Issues and specs live in GitHub Issues on `dcblanton78/ci-triage-agent`, via the `gh` CLI. See `docs/agents/issue-tracker.md`.

### Triage labels

Default vocabulary: `needs-triage`, `needs-info`, `ready-for-agent`, `ready-for-human`, `wontfix`. See `docs/agents/triage-labels.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created lazily. See `docs/agents/domain.md`.
