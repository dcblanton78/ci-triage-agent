import { readFileSync } from "node:fs";
import { SOURCES } from "@ci-triage/agent/score";
import { CATEGORIES } from "@ci-triage/agent/triage";
import { z } from "zod";

/** A Test Failure is keyed by its title path, a Job Failure by its job name. See GLOSSARY.md. */
const FailureKind = z.enum(["test", "job"]);

/** A Failure's key: the exact title path joined with " › ", or the exact job name. */
const FailureKey = z.string().trim().min(1);

const LabelSchema = z.strictObject({
  failure: FailureKey,
  kind: FailureKind,
  category: z.enum(CATEGORIES),
  /** Hindsight that disagrees with the Label goes here, never into the Label (ADR 0002). */
  note: z.string().min(1).optional(),
});

const ExclusionSchema = z.strictObject({
  failure: FailureKey,
  kind: FailureKind,
  /** Why the Evidence can't decide this Failure. Required: an exclusion must be explained. */
  reason: z.string().trim().min(1),
});

export const RunAttemptSchema = z.strictObject({
  owner: z.string().regex(/^[\w.-]+$/),
  repo: z.string().regex(/^[\w.-]+$/),
  runId: z.number().int().positive(),
  attempt: z.number().int().positive(),
});

export const AnswerKeySchema = z
  .strictObject({
    runAttempt: RunAttemptSchema,
    source: z.enum(SOURCES),
    labels: z.array(LabelSchema),
    excluded: z.array(ExclusionSchema),
  })
  .superRefine((key, ctx) => {
    // A Failure is either labeled or excluded, and appears once.
    const seen = new Set<string>();
    for (const { failure, kind } of [...key.labels, ...key.excluded]) {
      const id = `${kind}:${failure}`;
      if (seen.has(id)) {
        ctx.addIssue({ code: "custom", message: `${kind} Failure "${failure}" appears twice` });
      }
      seen.add(id);
    }
  });

export type RunAttempt = z.infer<typeof RunAttemptSchema>;
export type AnswerKey = z.infer<typeof AnswerKeySchema>;

/** Reads and validates an answer-key.json, naming the file in any error. */
export function readAnswerKey(file: URL): AnswerKey {
  const result = AnswerKeySchema.safeParse(JSON.parse(readFileSync(file, "utf8")));
  if (!result.success) {
    throw new Error(`Invalid Answer Key ${file.pathname}\n${z.prettifyError(result.error)}`);
  }
  return result.data;
}
