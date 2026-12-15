import { z } from "zod";
import { readFileSync } from "node:fs";

// One attempt's error. Only the message for now.
const ErrorSchema = z.object({
  message: z.string(),
});

// Playwright writes stdout/stderr lines as { text } or, for binary output, { buffer }.
const StdioSchema = z.union([z.object({ text: z.string() }), z.object({ buffer: z.string() })]);

// One attempt: the original run is retry 0, then retry 1, retry 2...
const ResultSchema = z.object({
  retry: z.number(),
  status: z.enum(["passed", "failed", "timedOut", "skipped", "interrupted"]),
  error: ErrorSchema.optional(), // passed attempts have no error
  stdout: z.array(StdioSchema),
  stderr: z.array(StdioSchema),
});

// One run of a spec in one Playwright project (e.g. chromium).
const TestSchema = z.object({
  projectName: z.string(),
  status: z.enum(["expected", "unexpected", "flaky", "skipped"]),
  results: z.array(ResultSchema),
});

// One test(...) call in a spec file.
const SpecSchema = z.object({
  title: z.string(),
  file: z.string(),
  line: z.number(),
  tests: z.array(TestSchema),
});

// A file or a describe block. Suites nest, so the schema refers to itself.
// The getter delays that reference until Zod needs it, after SuiteSchema exists.
const SuiteSchema = z.object({
  title: z.string(),
  specs: z.array(SpecSchema),
  get suites() {
    return z.array(SuiteSchema).optional(); // inner describe blocks may have none
  },
});

// The whole report. Top-level suites are spec files.
export const ReportSchema = z.object({
  suites: z.array(SuiteSchema),
});

// TypeScript types derived from the schemas, so they can never drift apart.
export type Report = z.infer<typeof ReportSchema>;
export type Suite = z.infer<typeof SuiteSchema>;
export type Spec = z.infer<typeof SpecSchema>;
export type PlaywrightTest = z.infer<typeof TestSchema>;
export type TestResult = z.infer<typeof ResultSchema>;

/** Reads a Playwright JSON report from disk and validates its shape. Throws if it isn't one. */
export function loadReport(url: URL): Report {
  const text = readFileSync(url, "utf8");
  const json: unknown = JSON.parse(text);
  const result = ReportSchema.safeParse(json);

  if (!result.success) {
    throw new Error(
      `Not a valid Playwright JSON report: ${url.pathname}\n${z.prettifyError(result.error)}`,
    );
  }

  return result.data;
}
