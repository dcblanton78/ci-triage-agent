import { z } from "zod";

/** The four triage categories. Keep these names stable: the eval set depends on them. */
export const CATEGORIES = ["product-bug", "test-bug", "environment", "flaky"] as const;

/** The shape Claude must answer in. */
export const TriageSchema = z.object({
  failures: z.array(
    z.object({
      test: z
        .string()
        .describe(
          "The failing test's title path, joined with ' › ', or the job name when the job failed before any tests ran",
        ),
      category: z.enum(CATEGORIES),
      reason: z.string().describe("One or two sentences citing the evidence for the category"),
      issueDraft: z
        .string()
        .describe("A draft GitHub issue in Markdown. A human decides whether to file it."),
    }),
  ),
});

export type Triage = z.infer<typeof TriageSchema>;
