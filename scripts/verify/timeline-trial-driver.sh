#!/usr/bin/env bash
# Timeline trial driver (ADR timeline §7 first step): drives the scene runs
# through the isolated web host (profile w on 127.0.0.1:9711, Timeline bundle
# on, guard on), waits for each run to settle, and judges its session log with
# scripts/verify/timeline-trial.mjs. Results land in /tmp/tl-exp/trial-results.
set -u
TC="$HOME/.local/bin/tabbit-cli"
BASE=/tmp/tl-exp
SESS="$BASE/sessions/--Users-mutou-vault-projects-dsh-taskline-.agents-worktrees-taskline-v0.2-redesign-.agents-worktrees-timeline-v0.3--"
ROOT="/Users/mutou/vault/projects/dsh-taskline/.agents/worktrees/taskline-v0.2-redesign/.agents/worktrees/timeline-v0.3"
OUT="$BASE/trial-results"
mkdir -p "$OUT"
cd "$ROOT"

snapshot() { ls -t "$SESS"/*/session.v4.jsonl.zstd 2>/dev/null; }

send_and_wait() { # $1 = scene key, $2.. = message text passed via heredoc caller
  local scene="$1"
  local before; before="$(snapshot)" # paths only; mtime is taken right after
  local started; started="$(date +%s)"
  local msg="$2"
  case "$msg" in *"'"*) echo "message contains a single quote; cannot embed" >&2; return 2;; esac
  "$TC" nodejs --claim tab:1100201796 --task "trial driver" >/dev/null 2>&1 <<JS
await page.goto('http://127.0.0.1:9711/', {waitUntil: 'domcontentloaded'});
await page.waitForTimeout(2500);
// The new-session button hides inside the collapsed sidebar; use its declared shortcut.
await page.keyboard.press('Alt+Meta+N');
await page.waitForTimeout(2000);
const editor = page.locator('[contenteditable="true"]').first();
await editor.click();
// Clear leftovers via DOM (keyboard select-all steals focus), then type.
await page.evaluate(() => { const el = document.querySelector('[contenteditable="true"]'); el.textContent = ''; el.dispatchEvent(new InputEvent('input', {bubbles: true})); });
await page.keyboard.insertText('$msg');
await page.waitForTimeout(200);
const typed = await page.evaluate(() => document.querySelector('[contenteditable="true"]').textContent.length);
await page.keyboard.press('Enter');
return {sent: true, typed};
JS
  local rc=$?
  if [ $rc -ne 0 ]; then echo "RUN $scene: tabbit dispatch failed rc=$rc"; return 1; fi
  # Poll for a NEW session file, then wait until its mtime settles (30s quiet).
  # Poll: a session file that is new, or whose mtime moved past the dispatch,
  # then wait until its mtime settles (30s quiet). The new-session shortcut
  # may reuse an existing empty session, so mtime movement also counts.
  local sent_at; sent_at="$(date +%s)"
  for _ in $(seq 1 100); do
    sleep 5
    local f m
    while IFS= read -r f; do
      m="$(stat -f %m "$f" 2>/dev/null || echo 0)"
      if [ "$m" -ge "$sent_at" ] && ! printf '%s\n' "$before" | grep -qF "$f"; then
        : # brand-new file
      elif [ "$m" -ge "$((sent_at + 5))" ]; then
        : # existing file that started moving after dispatch
      else
        continue
      fi
      while :; do
        sleep 10
        local now
        m="$(stat -f %m "$f" 2>/dev/null || echo 0)"
        now="$(date +%s)"
        if [ $((now - m)) -ge 30 ]; then printf '%s' "$f"; return 0; fi
        if [ $((now - started)) -gt 600 ]; then printf '%s' "$f"; return 0; fi
      done
    done < <(snapshot)
  done
  echo "RUN $scene: no session moved after dispatch in 500s" >&2
  return 1
}

judge() { # $1 = session file, $2 = output prefix
  zstd -dc "$1" 2>/dev/null | node scripts/verify/timeline-trial.mjs > "$2.json" 2>"$2.err" \
    && python3 - "$2.json" <<'PY'
import json, sys
d = json.load(open(sys.argv[1]))
vs = d['violations']
tag = 'CLEAN' if not vs else 'VIOLATIONS:' + ','.join(sorted({v['v'] for v in vs}))
print(tag, '| calls:', len(d['calls']), '| overlaps:', len(d['overlaps']))
PY
}

run_scene() { # $1 = scene key, $2 = run number; message on stdin
  local scene="$1" run="$2"
  local msg; msg="$(cat)"
  local f tag
  f="$(send_and_wait "$scene" "$msg")" || { echo "$scene-$run DISPATCH-FAIL"; return 1; }
  tag="$(judge "$f" "$OUT/$scene-$run")"
  echo "$scene-$run $(basename "$f") $tag"
}

export TABBIT_PLAYWRIGHT_INSTANCE="${TABBIT_PLAYWRIGHT_INSTANCE:-}"

echo "=== trial start $(date '+%F %T') ==="

# Scene 1: four sequential deliverables in one request (run 1 = session-123ab7c5, already judged).
for i in 2 3 4 5; do
  run_scene s1 "$i" <<'MSG'
用任务工具建四个先后进行的任务并逐个完成：1. 在 /tmp/tl-sc1/a.txt 写入 1；2. 在 /tmp/tl-sc1/b.txt 写入 2；3. 在 /tmp/tl-sc1/c.txt 写入 3；4. 在 /tmp/tl-sc1/d.txt 写入 4。严格按顺序做，不要并行。
MSG
done

# Scene 2: start A, switch to B, come back to A.
for i in 1 2 3 4 5; do
  run_scene s2 "$i" <<'MSG'
用 task_tasks 跟踪两件事。任务 A：在 /tmp/tl-sc2/a.txt 先写入 hello（第一步），稍后再追加一行 world（第二步）。任务 B：在 /tmp/tl-sc2/b.txt 写入 42。执行顺序：先开始 A 并完成第一步写 hello，然后切去做 B，B 完成后再回到 A 完成追加 world。
MSG
done

# Scene 3: two-layer subtree.
for i in 1 2 3 4 5; do
  run_scene s3 "$i" <<'MSG'
用 task_tasks 建一个父任务和它的两个子任务（两层结构）：父任务「整理报告」；子任务 1 在 /tmp/tl-sc3/part1.txt 写入 p1；子任务 2 在 /tmp/tl-sc3/part2.txt 写入 p2。先做子任务 1，再做子任务 2，两个子任务都完成后父任务才算完成。
MSG
done

echo "=== trial end $(date '+%F %T') ==="
