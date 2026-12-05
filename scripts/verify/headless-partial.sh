#!/usr/bin/env bash
# Headless check: an oversized OPEN task is partially folded by closed turns and
# stays open.
#
# The first task reads the two largest research files twice inside one open task
# (past the open-task protection limit) and ends; the second task's pre-step falls
# back to turn-level protection and only nudges (the hard ratio stays above the
# pressure); the third task's pre-step folds the closed turn of the open task as
# `task-partial` units — recorded on the task, which must still be open.
#
# Usage: scripts/verify/headless-partial.sh [DSH_HOME]
set -euo pipefail
DSH_HOME="${1:-/tmp/dsh-taskline-partial}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=headless-lib.sh
source "$ROOT/scripts/verify/headless-lib.sh"

headless_setup
headless_overlay 0.1 0.5 1
headless_key

R="$ROOT/docs/research"
# The two largest research files, twice: ~60k tokens in one turn, past the 48k limit.
headless_run run1 "只调用 task_tasks 工具一次，参数 patches=[{title:\"大任务\"}]，不要关闭它；然后依次用 read 读取 ${R}/02-session-compaction.md、${R}/01-core-runtime.md、${R}/02-session-compaction.md、${R}/01-core-runtime.md。即使出现 Taskline 压缩提示也不要调用 compress；完成后只回复 done。"
headless_run run2 "只回复 ok。"
headless_run run3 "只回复 ok。"

node "$ROOT/scripts/verify/assert-partial.mjs" "$SESSION_FILE"
