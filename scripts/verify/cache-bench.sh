#!/usr/bin/env bash
# Cache-hit benchmark: grow one session by reading large files turn after turn
# (≈ fileTokens of tool result per turn) until it has produced well over one
# context window, and measure the provider's prompt-cache hit rate from the
# usage records the session log keeps per request.
#
# Usage: scripts/verify/cache-bench.sh [DSH_HOME] [engine: taskline|stock] [turns] [fileTokens]
# Each turn reads three files once; 45 turns at 13.5k tokens ≈ 1.8M tokens produced.
#   taskline: this checkout's bundle with its default thresholds (soft 0.6 / hard 0.85)
#   stock:    the shipped compaction-basic engine, no taskline bundle
set -euo pipefail
DSH_HOME="${1:-/tmp/dsh-taskline-cache}"
ENGINE="${2:-taskline}"
TURNS="${3:-45}"
FILE_TOKENS="${4:-13500}"
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
# shellcheck source=headless-lib.sh
source "$ROOT/scripts/verify/headless-lib.sh"

WINDOW=1000000
if [ "$ENGINE" = "stock" ]; then headless_setup "$WINDOW" no-plugin; else headless_setup "$WINDOW"; fi
# Default thresholds for both engines: an empty overlay keeps the bundle's own config.
printf '[]\n' > "$OVERLAY"
headless_key

# Corpus: ~4 characters per token of numbered prose, distinct per file.
CORPUS="$DSH_HOME/corpus"
mkdir -p "$CORPUS"
python3 - "$CORPUS" "$((TURNS * 3))" "$FILE_TOKENS" <<'PY'
import os, random, sys
corpus, turns, tokens = sys.argv[1], int(sys.argv[2]), int(sys.argv[3])
random.seed(7)
words = ('ledger orbit lantern quarry velvet harvest signal meadow compass fabric '
         'ridge tunnel copper canvas breeze station marble forest pillar beacon ').split()
for index in range(1, turns + 1):
    target = tokens * 4
    parts, size = [], 0
    line = 0
    while size < target:
        line += 1
        text = f'{index}-{line} ' + ' '.join(random.choice(words) for _ in range(12)) + '\n'
        parts.append(text)
        size += len(text)
    with open(os.path.join(corpus, f'f-{index}.txt'), 'w') as handle:
        handle.write(''.join(parts))
PY

# Three files per turn, each read exactly once (the read tool truncates a file at
# ~54k chars; more files per turn rather than pagination keeps the load uniform).
run_turn() {
  local index="$1" task files=()
  local base=$(( (index - 1) * 3 ))
  for offset in 1 2 3; do files+=("$CORPUS/f-$((base + offset)).txt"); done
  task="用 read 工具依次读取 ${files[0]}、${files[1]}、${files[2]}，每个文件只读一次（不要分页续读），读取后只回复 ok，不要总结文件内容。"
  if [ "$ENGINE" = "taskline" ]; then
    if [ "$index" -eq 1 ]; then
      task="先调用 task_tasks（patches=[{title:\"阶段 1\"}]），再$task"
    elif [ $((index % 10)) -eq 1 ]; then
      local stage=$((index / 10 + 1))
      task="先调用 task_tasks（patches=[{id:\"t-$((stage - 1))\", status:\"done\"}]），再调用一次 task_tasks（patches=[{title:\"阶段 $stage\"}]），再$task"
    fi
  fi
  headless_run "turn$index" "$task"
  echo "turn $index done"
}

for index in $(seq 1 "$TURNS"); do run_turn "$index"; done

node "$ROOT/scripts/verify/cache-bench-report.mjs" "$SESSION_FILE" "$ENGINE"
