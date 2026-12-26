# CI Triage

Sorting failed CI runs into the reason they failed, so that a human knows what to fix and whether to file an issue.

## Failures

**Failure**:
The unit that gets one **Category**: either a **Test Failure** or a **Job Failure**.
_Avoid_: Error, break, red test

**Test Failure**:
A **Failure** of one test that failed on at least one try in the **Run Attempt**, even if a later retry passed. It is identified by the test's title path.

**Job Failure**:
A **Failure** of a CI job that produced no **Test Failures**, such as a setup, lint or build failure. It is identified by the job name. A job that has any Test Failures has no Job Failure.

## Categories

**Category**:
The reason a **Failure** happened. It is exactly one of `product-bug`, `test-bug`, `environment` or `flaky`.
_Avoid_: Type, class, verdict

**product-bug**:
The application behaves incorrectly.

**test-bug**:
The test itself is wrong, or the CI configuration the repo owns is wrong.

**environment**:
Something outside the repo that the run depends on was unavailable or degraded, such as a package registry, a service container or a third-party API.
_Avoid_: Infra, CI issue

**flaky**:
The **Failure** passed on retry with no code change. This takes precedence over every other **Category**, even when the underlying cause is known.

## Runs

**Run Attempt**:
One execution of a workflow run. It is what the agent triages; a re-run is a separate Run Attempt.
_Avoid_: Build, run (when the attempt matters)

## Evaluation

**Evidence**:
Everything the agent's tools return for one **Run Attempt**: its jobs and the logs of its failed jobs. Anything the tools don't return, such as a Playwright report, is not Evidence.
_Avoid_: Context, data

**Label**:
The correct **Category** for one **Failure**, assigned by a human from the **Evidence** for its **Run Attempt** alone, never hindsight.
_Avoid_: Ground truth, expected

**Answer Key**:
The **Labels** for every **Failure** in one **Run Attempt**.
_Avoid_: Ground truth

**Planted Failure**:
A **Failure** put into the demo app on purpose, so its cause is known by construction. Its **Label** still follows what happened in each **Run Attempt**.

**Real Failure**:
A **Failure** from a public repo's CI, labeled by hand.

**Eval Case**:
One **Run Attempt**, its frozen **Evidence** and its **Answer Key**.

**Eval Set**:
Every **Eval Case**, covering both **Planted Failures** and **Real Failures**. A **Failure** the evidence can't decide is left out, with the reason recorded.
_Avoid_: Ground truth, test set
