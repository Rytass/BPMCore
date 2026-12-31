#!/usr/bin/env bash
# Lists open pull requests whose head, CI result or mergeability changed since
# they were last marked as reviewed. The record is local to this clone.
set -euo pipefail

state="$(git rev-parse --path-format=absolute --git-common-dir)/pull-request-reviewed.json"
[[ -f "$state" ]] || echo '{}' >"$state"

list() {
  gh pr list --state open --limit 100 \
    --json number,title,author,headRefOid,isDraft,mergeable,statusCheckRollup |
    jq '[.[] | {
      number, title, draft: .isDraft, author: .author.login, head: .headRefOid,
      mergeable,
      ci: ([.statusCheckRollup[]? | .conclusion // .state // ""] |
        if length == 0 then "NONE"
        elif any(. == "FAILURE" or . == "ERROR" or . == "CANCELLED" or . == "TIMED_OUT") then "FAILED"
        elif any(. == "" or . == "PENDING") then "RUNNING"
        else "PASSED" end)
    }] | sort_by(.number)'
}

case "${1:-}" in
  --reviewed)
    number="${2:?pull request number}"
    head="${3:?reviewed head SHA}"
    entry="$(list | jq --argjson n "$number" --arg head "$head" \
      '.[] | select(.number == $n and .head == $head) | {head, ci, mergeable}')"
    [[ -n "$entry" ]] || { echo "PR $number is not open at $head" >&2; exit 1; }
    updated="$(jq --arg n "$number" --argjson entry "$entry" '.[$n] = $entry' "$state")"
    printf '%s\n' "$updated" >"$state"
    ;;
  --all) list ;;
  '')
    # GitHub answers UNKNOWN while it works mergeability out: not a change.
    list | jq --slurpfile seen "$state" '[.[] | . as $pr |
      ($seen[0][$pr.number | tostring] // {}) as $last |
      select($pr.draft | not) | select($pr.ci != "RUNNING") |
      select($pr.head != $last.head or $pr.ci != $last.ci or
        ($pr.mergeable == "CONFLICTING" and $last.mergeable != "CONFLICTING"))]'
    ;;
  *) echo "usage: $0 [--all | --reviewed <number> <head>]" >&2; exit 2 ;;
esac
