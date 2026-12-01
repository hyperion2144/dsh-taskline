# Verification scripts

Isolated instance (never the desktop profile):

```sh
export DSH_HOME=/tmp/v2-verify
dsh plugin --profile w add file:"$PWD/packages/dsh-taskline"
# add @deepseek-ai/dsh-web-app to the profile's dsh.profile.bundles and a provider patch
dsh --profile w --port 9700 --host 127.0.0.1 --no-open
```

- `web-flow.mjs <url>` — task_tasks create → read → close → `/compact` → `recall`; prints the UI tail per turn.
- `web-model-fold.mjs <url>` — soft-threshold nudge then a model-written `compress`.
- `web-shots.mjs <url>` — screenshots of tool cards, injection rows, the task tree badge and the fold page.
- `web-fork.mjs <url>` then `assert-fork.mjs <child session log>` — fork a session with an open task from the UI; the child must carry the inherited task and a `fork` record naming it.

## Headless mount check

```sh
scripts/verify/headless-mount.sh            # throwaway DSH_HOME, shipped headless profile
```

Each script installs this checkout into a fresh `headless` profile and drives one scenario with a
`--patch` overlay (small window, low thresholds), asserting from the session log:

- `headless-mount.sh` (`assert-mounted.mjs`) — the engine ran the between-step check, folded
  automatically after an unanswered nudge, and every committed compaction transaction carries a
  taskline fold record (the stock engine would fold without one).
- `headless-partial.sh` (`assert-partial.mjs`) — an oversized OPEN task is partially folded by
  its closed turns (`task-partial` units) and stays open.
- `headless-refold.sh` (`assert-refold.mjs`) — closed tasks fold one by one; the checkpoints
  they leave, separated only by leftovers too small to fold, are re-folded as one summary group.

Never edit the installed bundle in a test profile: pnpm hard-links `file:` dependencies back
into this checkout. Use `dsh --patch <overlay.yml>` instead.

## cache-bench.sh — 缓存命中率基准

`scripts/verify/cache-bench.sh [DSH_HOME] [taskline|stock] [turns] [fileTokens]`：隔离实例里每轮 `read` 三个文件（各读一次），把一个会话推到窗口两倍以上的内容量，再用 `cache-bench-report.mjs` 从会话日志的 `usage.cacheReadTokens` 算命中率，按请求携带的上下文大小分桶。结果与结论见 `docs/benchmarks/cache-hit.md`。会消耗真实的 MiniMax token（两组各 45 轮约 20–30 分钟）。

