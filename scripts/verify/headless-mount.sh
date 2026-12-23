#!/usr/bin/env bash
# Headless mount check for dsh-taskline v0.2.
#
# Boots the shipped `headless` profile in a throwaway DSH_HOME with this
# checkout's bundle installed, runs tasks in one session, and asserts from
# the session log (assert-mounted.mjs) that:
#   1. taskline's engine ran the between-step pressure check (a taskline record
#      exists that only TasklineEngine writes),
#   2. the engine stayed live between steps: large tool results are stored on
#      arrival (ccr records — the new architecture's below-the-line handler),
#   3. every compaction transaction carries a taskline fold record — the stock
#      engine, had it stayed mounted, would fold without one, and
#   4. below the hard line the engine never folds by itself: the model is the
#      only writer there (ADR 0015).
# Thresholds go in through a `--patch` overlay, never by editing the installed
# bundle: pnpm hard-links `file:` dependencies back into this checkout.
#
# Usage: scripts/verify/headless-mount.sh [DSH_HOME]
set -euo pipefail
DSH_HOME="${1:-/tmp/dsh-taskline-headless}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=headless-lib.sh
source "$ROOT/scripts/verify/headless-lib.sh"

headless_setup 126000
# A small window (60k a request can fill of one declared 126k); the hard line
# sits at min(50% × 126k, 95% × 60.5k) ≈ 57k. The growth reference seeds at the
# first check (bili's baseline), so the session must GROW past the effective
# floor (max(20000, 45% × step) = 20000 here) after that: run1 answers ok only
# and seeds the baseline low; run2's closed task reads the neutral corpus file
# plus three docs (about 25k tokens) and crosses it; run3 watches the gate
# re-fire or stay quiet. Pruning is off: this check is about the nudge.
headless_overlay 5000 0.5
headless_key

# Neutral numbered prose (nothing about taskline itself: a document about the
# plugin once sent the model reading its source instead of calling compress).
NEUTRAL="$DSH_HOME/corpus/ledger.txt"
mkdir -p "$DSH_HOME/corpus"
python3 - "$NEUTRAL" <<'PY'
import os, sys
path = sys.argv[1]
lines = []
for index in range(1, 361):
    lines.append(f'{index}. The quarterly ledger lists {index * 7} items across {index % 9 + 2} stations; the clerk signs page {index} before the archive closes.\n')
with open(path, 'w') as handle:
    handle.write(''.join(lines))
PY
headless_run run1 "只回复 ok。"
headless_run run2 "依次调用工具，每一步只调用一个：task_tasks（patches=[{title:\"挂载验证\"}])，read（读取 ${NEUTRAL}，只读一次，不要分页续读），read（读取 ${ROOT}/docs/spec-v0.1.md），read（读取 ${ROOT}/README.md），read（读取 ${ROOT}/GLOSSARY.md)，task_tasks（patches=[{id:\"t-1\", status:\"done\"}])；完成后只回复 done。不要调用 compress。"
headless_run run3 "只回复 ok。"
headless_run run4 "只回复 ok。"
node "$ROOT/scripts/verify/assert-mounted.mjs" "$SESSION_FILE"
