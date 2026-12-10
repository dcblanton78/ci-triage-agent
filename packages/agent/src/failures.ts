import type { Report, Suite } from "./report.js";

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
