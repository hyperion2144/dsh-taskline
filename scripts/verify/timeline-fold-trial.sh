#!/usr/bin/env bash
# S4 fold trial (t-31.7): model-driven compress -> fold -> recall, judged by
# scripts/verify/s4-fold-trial.mjs. Runs against the isolated web host.
set -u
source /tmp/tl-exp/trial-lib.sh
OUT=/tmp/tl-exp/trial-results

MSG='做一个小型试验任务，严格按步骤顺序来：1.用 timeline_tasks 建两个任务：任务一要求写一段河流生态的详细说明（不少于 800 字，分三段：水源、鱼类、人类影响）；任务二要求写一段山岳生态的详细说明（不少于 800 字，分三段：植被、动物、气候）。2.逐个开始并完成这两个任务，每个任务的说明正文直接写进你的回复里，不要创建文件。3.两个任务都完成后，调用 compress 工具，把已完成的任务单元折叠掉，每个单元给一句摘要。4.折叠完成后，调用 recall 工具取回其中一条折叠摘要，并在回复的最后原样复述取回内容的前 30 个字。'
echo "=== dispatch $(date +%H:%M:%S) ==="
if ! f=$(send_and_wait s4 "$MSG"); then echo "S4: dispatch/wait failed"; exit 1; fi
echo "S4 session file: $f"

echo "=== discipline judge (timeline-trial.mjs) ==="
judge "$f" "$OUT/s4" || true

echo "=== fold judge (s4-fold-trial.mjs) ==="
zstd -dc "$f" 2>/dev/null | node "$ROOT/scripts/verify/s4-fold-trial.mjs" > "$OUT/s4-fold.json" 2>"$OUT/s4-fold.err" \
  && node -e 'const j=require("/tmp/tl-exp/trial-results/s4-fold.json");console.log(JSON.stringify({clean:j.clean,compressCalls:j.compressCalls.length,recallCalls:j.recallCalls.length,recalls:j.recalls.length,folds:j.folds.length,byModel:j.folds.filter(x=>x.by==="model").length,byEngine:j.folds.filter(x=>x.by==="engine").length,nudges:j.nudges.length,overlaps:j.overlaps.length,ownershipProblems:j.ownershipProblems.length}))'
