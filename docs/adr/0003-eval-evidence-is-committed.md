# Eval evidence is committed, not cached

Everything fetched from GitHub goes into the gitignored `.cache/`, but the cache lives on one laptop and GitHub expires the originals, so an Eval Case that depended on it could not be reproduced in CI or by anyone cloning the repo. Each Eval Case's evidence (its jobs list and the logs of its failed jobs) is therefore frozen as a snapshot committed under `evals/`. The cache is for collecting; the Eval Set is for keeping. All of it is public CI data from public repos.

A snapshot holds the raw GitHub API responses, named as `cacheFileName()` names them, so the MCP server serves them like its cache and every eval exercises the real tool code: a tool change that hides evidence shows up as an accuracy drop. Playwright report artifacts join the snapshot only once an MCP tool reads them; until then they are not Evidence, and copying them would only add megabytes. Demo-app Eval Cases are frozen the same way, never run live, because a planted flaky test's Label depends on how that Run Attempt went.

## Considered Options

- **Snapshot the tools' trimmed output.** Smaller, but it freezes today's tool behaviour and takes the MCP server out of the eval.
- **Run the demo suite live for each eval.** Rejected: the score would swing with whether the flaky test happened to pass on retry.

- **Snapshots stored outside git (release asset or bucket), downloaded in CI.** Keeps the repo small, but adds a moving part and a second place the Eval Set can drift from.
- **Run the accuracy gate locally only.** Rejected: the gate in GitHub Actions is the point of Post 3.
