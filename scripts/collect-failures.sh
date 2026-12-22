#!/usr/bin/env bash
# Saves recent failed GitHub Actions runs into .cache/github/ before GitHub deletes them.
# Playwright report artifacts can expire after 7 days, so this runs daily, from a
# launchd agent outside the repo (~/Library/LaunchAgents/). For each failed run it saves the jobs list, the log of every
# failed job, and, when a Playwright job failed, the run's Playwright report artifacts.
#
# Read-only: it only GETs from GitHub. Files are named the way the MCP server's
# cacheFileName() names them, so the server reads them from the cache.
# Existing files are never refetched, so it is safe to run as often as you like.
#
# Auth: uses the gh CLI's own login (`gh auth status`); no token is read or printed.
#
# Usage: scripts/collect-failures.sh [lookback_days]   (default 2)

set -euo pipefail

# One source per line: "owner/repo workflow-file report-job-pattern report-artifact-prefix".
# Logs of every failed job are always saved. Report artifacts are saved only when a
# failed job's name matches the pattern; "-" for both saves logs only.
SOURCES=(
  # Playwright runs inside CI - Node.js as the job "E2E / Run Playwright Tests (chromium)".
  "freeCodeCamp/freeCodeCamp node.js-tests.yml [Pp]laywright playwright-report"
  # Logs only: its UI tests upload Playwright traces, not reports, and they are large.
  "RocketChat/Rocket.Chat ci.yml - -"
)
LOOKBACK_DAYS="${1:-2}"
MAX_RUNS=200
MAX_ARTIFACT_BYTES=$((100 * 1024 * 1024)) # skip reports with full traces/videos past this

REPO_ROOT="$(cd "$(dirname "$0")/.." && pwd)"
CACHE_DIR="$REPO_ROOT/.cache/github"
mkdir -p "$CACHE_DIR"

log() { printf '%s %s\n' "$(date -u +%Y-%m-%dT%H:%M:%SZ)" "$*"; }

# Mirrors cacheFileName() in packages/mcp-github-actions/src/github.ts,
# plus an extension: "/repos/a/b/x?y=1" → "repos_a_b_x_y_1.<ext>"
cache_path() {
  local name
  name="$(printf '%s' "$1" | sed -E 's/[^a-zA-Z0-9]+/_/g; s/^_//')"
  printf '%s/%s.%s' "$CACHE_DIR" "$name" "$2"
}

# GETs an API path into the cache unless it is already there. Writes to a temp file
# first, so an interrupted download never leaves a partial file the server would trust.
fetch() {
  local api_path="$1" file="$2"
  if [[ -s "$file" ]]; then return 0; fi
  if gh api "$api_path" >"$file.tmp" 2>/dev/null; then
    mv "$file.tmp" "$file"
    log "saved $(basename "$file")"
  else
    rm -f "$file.tmp"
    log "WARN could not fetch $api_path"
    return 1
  fi
}

saved_before=$(find "$CACHE_DIR" -type f | wc -l | tr -d ' ')
since="$(date -u -v-"${LOOKBACK_DAYS}"d +%Y-%m-%d)"

for source in "${SOURCES[@]}"; do
  read -r repo workflow report_job_pattern report_prefix <<<"$source"
  log "$repo $workflow: failed runs since $since"

  runs="$(gh run list -R "$repo" --workflow "$workflow" --status failure \
    --created ">=$since" --limit "$MAX_RUNS" --json databaseId,attempt \
    --jq '.[] | "\(.databaseId) \(.attempt)"')"

  while read -r run_id attempt; do
    [[ -z "$run_id" ]] && continue

    jobs_path="/repos/$repo/actions/runs/$run_id/attempts/$attempt/jobs?per_page=100"
    jobs_file="$(cache_path "$jobs_path" json)"
    fetch "$jobs_path" "$jobs_file" || continue

    report_job_failed=false
    while IFS=$'\t' read -r job_id job_name; do
      [[ -z "$job_id" ]] && continue
      logs_path="/repos/$repo/actions/jobs/$job_id/logs"
      fetch "$logs_path" "$(cache_path "$logs_path" log)" || true
      if [[ "$report_job_pattern" != "-" && "$job_name" =~ $report_job_pattern ]]; then
        report_job_failed=true
      fi
    done < <(jq -r '.jobs[] | select(.conclusion == "failure") | "\(.id)\t\(.name)"' "$jobs_file")

    if [[ "$report_job_failed" == true ]]; then
      artifacts_path="/repos/$repo/actions/runs/$run_id/artifacts"
      artifacts_file="$(cache_path "$artifacts_path" json)"
      fetch "$artifacts_path" "$artifacts_file" || continue

      while IFS=$'\t' read -r artifact_id size; do
        [[ -z "$artifact_id" ]] && continue
        if ((size > MAX_ARTIFACT_BYTES)); then
          log "WARN skipped artifact $artifact_id: $size bytes is over the limit"
          continue
        fi
        zip_path="/repos/$repo/actions/artifacts/$artifact_id/zip"
        fetch "$zip_path" "$(cache_path "$zip_path" zip)" || true
      done < <(jq -r --arg prefix "$report_prefix" '.artifacts[]
        | select((.name | startswith($prefix)) and (.expired | not))
        | "\(.id)\t\(.size_in_bytes)"' "$artifacts_file")
    fi
  done <<<"$runs"
done

saved_after=$(find "$CACHE_DIR" -type f | wc -l | tr -d ' ')
log "done: $((saved_after - saved_before)) new files, $(du -sh "$CACHE_DIR" | cut -f1) cached"
