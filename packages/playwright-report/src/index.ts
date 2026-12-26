// Reading and summarising Playwright JSON reports. Shared by the agent and the MCP server.
export { loadReport, ReportSchema } from "./report.js";
export type { PlaywrightTest, Report, Spec, Suite, TestResult } from "./report.js";
export { collectFailures } from "./failures.js";
export type { Attempt, Failure } from "./failures.js";
