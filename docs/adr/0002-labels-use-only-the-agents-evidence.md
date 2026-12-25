# Labels use only the agent's evidence

A Label is the Category a careful human would give using only what the agent's tools return for that Run Attempt (its jobs, logs and Playwright report), never hindsight such as a later re-run, a fix commit or an issue thread. Otherwise accuracy would partly measure what information the agent can reach rather than how well it reasons, and model comparisons would be unfair. When hindsight disagrees, it goes in a note beside the Label, not into the Label.

## Considered Options

- **Label the true cause, using everything known in hindsight.** Rejected for the reason above.

## Consequences

- A Planted Failure's Label depends on the Run Attempt: the planted flaky test is `flaky` when a retry passed, and `test-bug` when every try failed, so a single static key per test doesn't work for it.
- A Failure the evidence can't decide is left out of the Eval Set, with the reason recorded, rather than given a best guess.
- A flaky test in a job that passed is out of scope: `get_failed_jobs` never returns that job, so the agent can't see it.
