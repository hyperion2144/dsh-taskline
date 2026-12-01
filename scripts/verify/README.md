# Verification scripts

Isolated instance (never the desktop profile):

```sh
export DSH_HOME=/tmp/v2-verify
dsh plugin --profile w add file:"$PWD/packages/dsh-taskline"
# add @deepseek-ai/dsh-web-app to the profile's dsh.profile.bundles and a provider patch
dsh --profile w --port 9700 --host 127.0.0.1 --no-open
```

- `web-flow.mjs <url>` — task_tasks create → read → close → `/compact` → `recall`; prints the UI tail per turn.
- `web-model-fold.mjs <url>` — a growth nudge then a model-written `compress`.
- `web-shots.mjs <url>` — screenshots of tool cards, injection rows, the task tree badge and the fold page.
- `web-control.mjs <url>` then `assert-control.mjs <session log>` — a task runs several read steps; pause is clicked in the
  sidebar while it runs: the agent applies it after its current step and ends the turn; continue is clicked while
  idle: it opens a turn of its own and the agent activates the task (ADR 0011).
- `web-fork.mjs <url>` then `assert-fork.mjs <child session log>` — fork a session with an open task from the UI; the child must carry the inherited task and a `fork` record naming it.

## Model route

The headless scenarios and the benchmarks take one route, set by `ROUTE`:

- `minimax` (default): llm-pi-ai, provider `minimax-cn`, `MiniMax-M3.1-Flash`; the key is read
  from `MINIMAX_CN_API_KEY` (`MINIMAX_KEY_REF` to name another credential reference).
- `commandcode`: the Command Code provider plugin (`@mars-sea/dsh-commandcode-provider`, linked
  from the desktop profile's install), model `deepseek/deepseek-v4.1-flash`, served from the account its
  `modelAccountRules` names as in the desktop profile (`COMMANDCODE_API_KEY_2`; `COMMANDCODE_KEY_REF`
  to name another). The route caps the per-turn output at 65,536 tokens: the stock engine reserves the
  request's `max_tokens` out of the window before it can compact, and the route's default of 131,072
  leaves it no pressure budget on a 200k window (it then never compacts on its own).

A reference that is not in the environment is read from the desktop installation's credential store
(`~/.dsh/.credentials.yaml`). `cache-bench-report.mjs` prices a run as its route's model (DeepSeek V4.1
Flash: list prices at peak hours), or as `PRICE_MODEL`.

## Headless mount check

```sh
scripts/verify/headless-mount.sh            # throwaway DSH_HOME, shipped headless profile
```

Installs this checkout into a fresh `headless` profile and asserts from the session log:
the engine ran the between-step check and a fold or a nudge landed, and every
committed compaction transaction carries a taskline fold record (the stock engine
would fold without one).

## Session Marathon（真实场景对比，billion-context 论文 §8.1 的方法）

```sh
ROUTE=commandcode scripts/verify/marathon/run.sh [DSH_HOME] [taskline|stock] [window]
```

One session, 16 serial rounds: 12 real coding rounds over a generated sample
project (`marathon/sample-project.sh` — add modules, cross-file renames, a
refactor, two seeded bugs; the driver runs `node --test` after each and records
the pass rate) and 4 recall-from-memory probes, two of them about the session's
early rounds. The prompts never mention compress, tasks or folding: what the
agent does under pressure is part of the comparison. Arms run one after another
(one provider account, caches must not evict each other).

`marathon/score.mjs <session log> <notes>` scores the probes (expected keywords
in the replies), prints the taskline activity (nudges, folds by writer and tier,
compress and recall calls) and the per-round test results;
`cache-bench-report.mjs <session log> <label>` meters hit rate, cost, context
peaks from the same log. Numbers and conclusions live in
`docs/benchmarks/cache-and-cost.md`.

## Retired

The per-scenario scripts (`headless-small/hard/prune/partial/gap/fills/absorb/
refold`), their assertions and the file-reading benchmark (`cache-bench.sh`, the
sweep) were retired with [ADR 0015](../../docs/adr/0015-triggers-follow-billion-context-decide-nudge.md):
they drove rounds of `read` with the answer spelled out（「只回复 ok」）—— a
workload no real session has — and their overlays set knobs（`autoFold`、按窗口算的一步）that no longer exist. The marathon replaces them as the
behavioral check; `cache-bench-report.mjs` stays as the meter for any session log.
