import { stripVTControlCharacters } from "node:util";

import type { Report, Suite, TestResult } from "./report.js";

/** Returns the title of every spec in this suite and all suites nested inside it. */
export function collectSpecTitles(suite: Suite): string[] {
  const titles: string[] = [];

  // 1. Specs directly in this suite.
  for (const spec of suite.specs) {
    titles.push(spec.title);
  }

  // 2. Specs in child suites: same question, one level down.
  for (const child of suite.suites ?? []) {
    titles.push(...collectSpecTitles(child));
  }

  return titles;
}

/** Returns every spec title in the whole report. */
export function collectAllSpecTitles(report: Report): string[] {
  const titles: string[] = [];
  for (const suite of report.suites) {
    titles.push(...collectSpecTitles(suite));
  }
  return titles;
}

/** One run of a test: the first try, or a retry. */
export interface Attempt {
  retry: number;
  status: TestResult["status"];
  error: string | null;
}

/** One failing (or flaky) test, with what the agent needs to triage it. */
export interface Failure {
  titlePath: string[];
  file: string;
  line: number;
  projectName: string;
  status: "unexpected" | "flaky";
  attempts: Attempt[];
}

/** Converts one raw Playwright result into a clean attempt for the agent. */
function toAttempt(result: TestResult): Attempt {
  return {
    retry: result.retry,
    status: result.status,
    error: result.error === undefined ? null : stripVTControlCharacters(result.error.message),
  };
}

/** Collects failures from this suite and every suite nested inside it. */
function collectFailuresFromSuite(suite: Suite, parentPath: string[]): Failure[] {
  // Blank 1: where this suite sits = where its parent sat, plus its own title.
  const path = [...parentPath, suite.title];
  const failures: Failure[] = [];

  for (const spec of suite.specs) {
    for (const test of spec.tests) {
      // Blank 2: skip tests that passed or were skipped.
      if (test.status !== "unexpected" && test.status !== "flaky") {
        continue;
      }
      failures.push({
        // Blank 3: the suite's path plus this spec's own title.
        titlePath: [...path, spec.title],
        file: spec.file,
        line: spec.line,
        projectName: test.projectName,
        status: test.status,
        attempts: test.results.map(toAttempt),
      });
    }
  }

  for (const child of suite.suites ?? []) {
    // Blank 4: the child's parent is this suite, so it gets `path`, not `parentPath`.
    failures.push(...collectFailuresFromSuite(child, path));
  }

  return failures;
}

/** Returns every failing or flaky test in the whole report. */
export function collectFailures(report: Report): Failure[] {
  const failures: Failure[] = [];
  for (const suite of report.suites) {
    failures.push(...collectFailuresFromSuite(suite, []));
  }
  return failures;
}
