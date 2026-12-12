#!/usr/bin/env bash
# Session Marathon (billion-context paper §8.1): one session, 16 serial rounds —
# 12 real coding rounds over the sample project (add modules, cross-file renames,
# a refactor, two seeded-bug fixes; the driver runs `node --test` after each and
# records the pass rate) and 4 recall-from-memory probes (two of them about the
# session's early rounds). The prompts never mention compress, tasks or folding:
# what the agent does under pressure is part of what the two arms are compared on.
#
# Usage: scripts/verify/marathon/run.sh [DSH_HOME] [engine: taskline|stock] [window] [rounds]
#   rounds: 16 (default) or 32 — the 16-round list run twice; the second pass
#   keeps evolving the same project, which is what pushes a small window into
#   its pressure bands (the 16-round run stays under them)
#   taskline: this checkout's bundle, default settings (CCP on, tiers on)
#   stock:    the shipped compaction-basic engine, no taskline bundle
# The session log lands in <DSH_HOME>/marathon/<label>.jsonl.zstd; the driver's
# own notes (test results, timings) in <DSH_HOME>/marathon/<label>.notes.md.
set -euo pipefail
DSH_HOME="${1:-/tmp/dsh-taskline-marathon}"
ENGINE="${2:-taskline}"
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
# shellcheck source=../headless-lib.sh
source "$ROOT/scripts/verify/headless-lib.sh"

WINDOW="${3:-200000}"
ROUNDS="${4:-16}"
TAG=""
if [ "$WINDOW" -ne 1000000 ]; then TAG="$((WINDOW / 1000))k"; fi
if [ "${ROUTE:-minimax}" != minimax ]; then TAG="$TAG-$ROUTE"; fi
if [ "$ENGINE" = "stock" ]; then
  LABEL="stock${TAG:+-$TAG}"
  headless_setup "$WINDOW" no-plugin
  printf '[]\n' > "$OVERLAY"
else
  LABEL="taskline${TAG:+-$TAG}"
  headless_setup "$WINDOW"
  printf '[]\n' > "$OVERLAY"
fi
headless_key

PROJECT="$DSH_HOME/project"
bash "$ROOT/scripts/verify/marathon/sample-project.sh" "$PROJECT" >/dev/null
NOTES="$DSH_HOME/marathon/$LABEL.notes.md"
mkdir -p "$DSH_HOME/marathon"
: > "$NOTES"
echo "# marathon $LABEL — $(date '+%F %T') — project $PROJECT" >> "$NOTES"

# Run the project's tests after a coding round and record the counts.
run_tests() {
  local round="$1" out
  out="$(cd "$PROJECT" && node --test 2>&1 | grep -E "^ℹ (pass|fail)" | tr '\n' ' ' || true)"
  echo "round $round tests: ${out:-no output}" >> "$NOTES"
}

round() {
  local name="$1" prompt="$2" kind="${3:-code}"
  echo "=== $name $(date '+%T')"
  headless_run "$name" "$prompt"
  if [ "$kind" = "code" ]; then run_tests "$name"; fi
  echo "$name done $(date '+%T')" >> "$NOTES"
}

P="$PROJECT"
batch() {
round r1 "在 ${P}/src 下新建 textcase.js：导出 toKebab、toSnake、toCamel 三个函数（输入是驼峰或空格/连字符/下划线分隔的字符串）。在 ${P}/test/textcase.test.mjs 用 node:test 补几个测试。完成后在 ${P} 目录跑 node --test 确认通过，最后只回复一句完成摘要。"
round r2 "在 ${P}/src 下新建 template.js：导出 render(text, data)，把 {{key}} 替换成 data 里对应的值。在 ${P}/test/template.test.mjs 用 node:test 补测试（已知键的替换写两个用例）。跑 node --test 确认通过，回复一句摘要。"
round r3 "把 ${P} 项目里 src/textcase.js 导出的 toKebab 改名为 kebab：所有引用与测试一起更新。跑 node --test 确认通过，回复一句摘要。"
round r4 "修复 ${P}/src/parse.js：parseRange('2-5') 现在返回 [2,3,4]，少包含最后一个元素。修复它并补一条回归测试。跑 node --test 确认全部通过，回复你修复了什么。"
round p1 "不要读任何文件、不要用任何工具：凭记忆回答——这个会话里最早创建的模块叫什么名字？它当时导出了哪三个函数？" probe
round r5 "重构 ${P}/src/store.js：把它里面的序列化逻辑抽到新文件 ${P}/src/serialize.js（导出 serialize 和 deserialize），store 保持对外 API 不变并改为使用新模块。跑 node --test 确认通过，回复一句摘要。"
round r6 "在 ${P}/bin 下新建 tally.js：读取 ${P}/data/items.json，用 src/store.js 里的 sum 统计 qty 总数并打印。跑 node --test 确认没有破坏任何东西，回复一句摘要。"
round r7 "在 ${P}/src 下新建 diff.js：导出 countChanged(textA, textB)，返回两段多行文本的差异条数（只在 A 或只在 B 里出现的行数之和）。测试覆盖。跑 node --test，回复一句摘要。"
round r8 "${P}/src/math.js 的 fib 存在重复计算：给它加缓存（对外 API 与返回值不变），并补一条测试断言 fib(20) === 6765。跑 node --test 确认通过，回复一句摘要。"
round p2 "不要读任何文件、不要用任何工具：凭记忆回答——刚才修复的 parse.js 的 bug 是什么问题？补的回归测试测的是哪个输入？" probe
round r9 "修复 ${P}/src/template.js：render 遇到 data 里不存在的键时，现在会把占位符替换成字符串 undefined；正确行为是保留 {{key}} 原样。修复并补回归测试。跑 node --test 确认通过，回复你修复了什么。"
round r10 "在 ${P}/src 下新建 csv.js：导出 parseCsv（逗号分隔，支持双引号包裹的字段）与 toCsv。测试至少五个断言。跑 node --test 确认通过，回复一句摘要。"
round r11 "把 ${P} 项目里的 serialize.js 模块整体改名为 marshal.js，导出函数改名 marshal / unmarshal：所有引用与测试一起更新。跑 node --test 确认通过，回复一句摘要。"
round r12 "给 ${P} 写 README.md：一段项目简介，src 下每个模块一行说明。回复一句摘要。"
round p3 "不要读任何文件、不要用任何工具：凭记忆回答——这个会话里第 7 轮新增的模块叫什么、导出了什么函数？第 11 轮把哪个模块改成了什么名字？" probe
round p4 "不要读任何文件、不要用任何工具：凭记忆回答——这个会话里你一共修过两个 bug，分别在哪个模块？各自用一句话说明是什么问题。" probe
}

for ((b = 1; b * 16 <= ROUNDS; b++)); do
  echo "=== batch $b ($(date +%T))"
  batch
 done

mkdir -p "$DSH_HOME/marathon"
cp "$SESSION_FILE" "$DSH_HOME/marathon/$LABEL.jsonl.zstd"
node "$ROOT/scripts/verify/marathon/score.mjs" "$DSH_HOME/marathon/$LABEL.jsonl.zstd" "$NOTES"
node "$ROOT/scripts/verify/cache-bench-report.mjs" "$DSH_HOME/marathon/$LABEL.jsonl.zstd" "$LABEL"
