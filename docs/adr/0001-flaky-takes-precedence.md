# `flaky` takes precedence over the cause

`flaky` is the only Category that names an observation (the Failure passed on retry) rather than a cause, so a flaky Failure always fits a second Category as well: the planted flaky test in the demo app is, underneath, a test-bug with a too-short timeout. We label it `flaky` whenever the evidence shows a pass on retry and put the cause in the triage's reason, because it keeps the four Category names stable for the eval set and scorers, makes every Label deterministic, and matches how Playwright itself reports a test that passed on retry.

## Considered Options

- **`flaky` only when no other cause can be found.** Rejected: whether a cause "can be found" is a judgement call, so two labelers (or the same one twice) would disagree.
- **`flaky` as a separate flag beside a cause Category.** The most faithful model, but it changes the triage schema and every scorer, and breaks the rule that the four names stay stable.
