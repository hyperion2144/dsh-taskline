#!/usr/bin/env bash
# Headless check: re-fold groups. Four closed tasks with large reads are folded
# one by one; the checkpoints they leave, separated only by leftovers too small
# to fold, form a group that the next pressure decision folds again as one
# `summary-group` unit.
#
# Usage: scripts/verify/headless-refold.sh [DSH_HOME]
set -euo pipefail
DSH_HOME="${1:-/tmp/dsh-taskline-refold}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=headless-lib.sh
source "$ROOT/scripts/verify/headless-lib.sh"

headless_setup 60000
headless_overlay 0.1 0.25 1
headless_key

SPEC="$ROOT/docs/spec-v0.1.md"
step() {
  local letter="$1"
  printf 'task_tasks（patches=[{title:"任务 %s"}]），read（读取 %s），task_tasks（patches=[{id:"t-%s", status:"done"}]）' "$letter" "$SPEC" "$2"
}
headless_run run1 "依次调用：$(step A 1)；$(step B 2)；$(step C 3)；$(step D 4)。每个任务都要先创建、再读取、再关闭；完成后只回复 done。"
headless_run run2 "只回复 ok。"
headless_run run3 "只回复 ok。"

node "$ROOT/scripts/verify/assert-refold.mjs" "$SESSION_FILE"
