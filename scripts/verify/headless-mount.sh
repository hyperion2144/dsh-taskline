#!/usr/bin/env bash
# Headless mount check for dsh-taskline v0.2.
#
# Boots the shipped `headless` profile in a throwaway DSH_HOME with this
# checkout's bundle installed, runs two tasks in one session, and asserts from
# the session log (assert-mounted.mjs) that:
#   1. taskline's engine ran the between-step pressure check (a taskline record
#      exists that only TasklineEngine writes),
#   2. every compaction transaction carries a taskline fold record — the stock
#      engine, had it stayed mounted, would fold without one, and
#   3. the unanswered nudge made the engine fold automatically (second task nudges,
#      third folds).
#
# Thresholds go in through a `--patch` overlay, never by editing the installed
# bundle: pnpm hard-links `file:` dependencies back into this checkout.
#
# Usage: scripts/verify/headless-mount.sh [DSH_HOME]
set -euo pipefail
DSH_HOME="${1:-/tmp/dsh-taskline-headless}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=headless-lib.sh
source "$ROOT/scripts/verify/headless-lib.sh"

headless_setup 60000
# A small window and low thresholds; one turn of patience. The second task's
# pre-step finds the closed task outside the protected turn and nudges; the
# third folds what the nudge asked for (schema minimum for hardRatio is 0.2).
headless_overlay 0.1 0.25 1
headless_key

SPEC="$ROOT/docs/spec-v0.1.md"
headless_run run1 "依次调用工具：task_tasks（patches=[{title:\"挂载验证\"}]），read（读取 ${SPEC}），task_tasks（patches=[{id:\"t-1\", status:\"done\"}]）；完成后只回复 done。"
headless_run run2 "只回复 ok。"
headless_run run3 "只回复 ok。"

node "$ROOT/scripts/verify/assert-mounted.mjs" "$SESSION_FILE"
