import { statSync } from "node:fs";
import { resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";

/** Names the env var in errors, so the person running the eval knows what to fix. */
export const EVIDENCE_DIR_VAR = "CI_TRIAGE_EVIDENCE_DIR";

/**
 * Turns CI_TRIAGE_EVIDENCE_DIR into the cache directory URL for offline mode, checking it
 * at startup: a mistyped folder would otherwise surface as an "Offline cache miss" on
 * every tool call, which looks like a gap in the snapshot rather than a bad path.
 * The agent passes an absolute path; a relative one resolves against `cwd`.
 * The trailing "/" matters: without it, new URL(file, dir) replaces the folder's last segment.
 */
export function evidenceCacheDir(value: string, cwd: string = process.cwd()): URL {
  const trimmed = value.trim();
  if (trimmed === "") {
    throw new Error(`${EVIDENCE_DIR_VAR} is set but empty`);
  }
  const dir = resolve(cwd, trimmed);
  const stats = statSync(dir, { throwIfNoEntry: false });
  if (!stats) {
    throw new Error(`${EVIDENCE_DIR_VAR} points at a folder that doesn't exist: ${dir}`);
  }
  if (!stats.isDirectory()) {
    throw new Error(`${EVIDENCE_DIR_VAR} points at a file, not a folder: ${dir}`);
  }
  return pathToFileURL(dir.endsWith(sep) ? dir : `${dir}${sep}`);
}
