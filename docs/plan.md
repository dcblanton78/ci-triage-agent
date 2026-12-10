# AI engineering sprint: Dec–Jan plan

Dec 10, 2026 · Clay Blanton

Working copy of the plan. The live version is in Claude Docs.

## Goal

By January 30, have a public GitHub repo and four LinkedIn posts showing a working agent built in code, with tracing, evals and tool governance, presented as quality engineering for AI systems.

Everything is built in public from the first commit, on your own time and your own machine, using public data. No One Call code, data or systems are involved, so there's no question about what you can show. Realism comes from real CI failures in open-source projects. The angle for the job search is "QEE extended to AI systems."

## First MCP server: GitHub Actions, read-only

Wrap GitHub Actions first. Large open-source projects with Playwright suites, Playwright's own repo among them, run their CI in public. That gives you real failures, flaky tests and logs that you're free to analyze and write about. Your demo app's deliberately flaky tests add the controlled cases you need for evals.

Keep the server to three read-only tools: list workflow runs, get a run's failed jobs, and fetch the logs or Playwright report artifact. GitHub already publishes an official MCP server. Writing a narrow one yourself is how you learn, and comparing the two makes good material for a post.

| Source                                 | What it gives the agent              | Role                         |
| -------------------------------------- | ------------------------------------ | ---------------------------- |
| Public repos on GitHub Actions         | Real failures, flaky history, logs   | Realism and Post 1 numbers   |
| Your demo app                          | Known, deliberately planted failures | Eval ground truth            |
| ReportPortal, run in Docker (optional) | Failure history, dashboards          | Second MCP server in January |

**Target repos:** [freeCodeCamp](https://github.com/freeCodeCamp/freeCodeCamp) is the primary source. It has one dedicated Playwright workflow with a browser × Node matrix and uploaded reports. [Cal.com](https://github.com/calcom/cal.com) is the second, with messier failures across its web app, app-store and embed suites. [Rocket.Chat](https://github.com/RocketChat/Rocket.Chat) is a backup, because its CI retries give pass-on-retry flaky labels for free.

The MCP server needs a GitHub token even for public repos, because logs and artifacts require authentication. Cache everything it fetches from day one, since artifacts expire.

## December: build in public

Build one layer at a time, so that each piece works before the next goes on top of it. Post 1 goes out before Christmas.

1. **Repo, demo app, agent loop:** a public repo, a small web app with deliberately flaky Playwright tests, and a TypeScript agent on the Claude Agent SDK that reads one Playwright JSON report.
2. **GitHub Actions MCP server:** three read-only tools (list runs, get failed jobs, fetch logs or report artifact), pointed at the public repos you choose.
3. **Triage agent:** sorts each failure into product bug, test bug, environment or flaky, and drafts an issue without filing it.
4. **Tracing:** OTel spans for each run, model call and tool call, viewed in a local Jaeger or Phoenix.
5. **Post 1:** what building a first agent in code against real CI failures taught you.
6. **Eval set:** label about 30 real failures by hand, plus every planted failure in the demo app. That becomes the ground truth for January.

## One Call through Dec 31

One Call contributes a reference and some conversations, never code or data, so nothing you build or post depends on it.

- [ ] Check your contractor agreement for any clause on side projects or outside work while the contract is active
- [ ] Build only on your own time, your own machine and your own accounts
- [ ] Give the repo a name with no link to One Call
- [ ] Ask the CTO for a reference that covers the QEE transformation
- [ ] Ask a few engineers what they'd want from a failure-triage agent. Use their answers as requirements and post material, with no internal details

## January: go deeper

December gives you a working system. January makes it measurable and governed, with evals getting two full weeks because that's where you stand out.

1. **Jan 5–9, trace-driven debugging.** Send traces to Langfuse or Phoenix and follow the GenAI semantic conventions. Done means: pick three wrong triages and explain each one from the trace alone. Post 2.
2. **Jan 12–23, evals.** Write a scorer for each triage category, run it against the December eval set, and add a GitHub Actions gate that fails the build when accuracy drops after a prompt or model change. Compare two models. Post 3.
3. **Jan 26–30, governance.** Put a gateway in front of the MCP servers (optionally adding a ReportPortal server) with a tool allowlist and an audit log. Finish the README with an architecture diagram and the eval results. Post 4.

## LinkedIn posts

Post when each milestone ships, and show something real every time: a number, a trace, a failing gate. Everything shown comes from the public repo.

| Post | Target date | Working title                                                     | Proof to show                                        |
| ---- | ----------- | ----------------------------------------------------------------- | ---------------------------------------------------- |
| 1    | Dec 23      | I built my first agent in code and pointed it at real CI failures | Repo link, the first triage accuracy number          |
| 2    | Jan 9       | Tracing an agent's wrong answer to the exact prompt and tool call | Trace screenshot                                     |
| 3    | Jan 23      | Regression testing for prompts: what QA already knows about AI    | CI run blocked by an accuracy drop, model comparison |
| 4    | Jan 30      | Which tools should an agent be allowed to touch?                  | Gateway audit log, architecture diagram              |

Post 3 is the most important one, because evals are where a QA background gives you an advantage most AI engineers don't have. End each post with a question, as Elena did, so people comment.
