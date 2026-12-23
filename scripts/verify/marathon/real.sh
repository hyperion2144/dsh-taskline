#!/usr/bin/env bash
# 1M real-workload marathon: the sample project cannot reach a 1M window's
# pressure lines arithmetically (~2.6k net tokens per round), so this variant
# points the marathon at THIS REPOSITORY — real sources read, real notes
# written into a throwaway export of the checkout, real commands run against
# the working checkout (read-only: one vitest spec, reference counts).
#
# Usage: scripts/verify/marathon/real.sh [DSH_HOME] [taskline|stock] [window] [batches]
#   batches: 1 = 12 coding rounds + 4 probes; 2 = two different real batches
#   (48 coding rounds + 8 probes); 3 = three batches (72 + 12).
# Each coding round reads one or two REAL source files, writes a notes file in
# the export, runs a real reference count or vitest spec, and reports one line.
# The prompts never mention compress, tasks or folding.
set -euo pipefail
DSH_HOME="${1:-/tmp/dsh-marathon-real}"
ENGINE="${2:-taskline}"
ROOT="$(cd "$(dirname "$0")/../../.." && pwd)"
# shellcheck source=../headless-lib.sh
source "$ROOT/scripts/verify/headless-lib.sh"

WINDOW="${3:-1000000}"
BATCHES="${4:-3}"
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

# Throwaway export of this checkout's tree (no .git, no node_modules): the
# model writes its notes here; nothing in the real checkout is ever written.
WORK="$DSH_HOME/repo"
rm -rf "$WORK"
mkdir -p "$WORK/docs/marathon"
(cd "$ROOT" && git archive HEAD | tar -x -C "$WORK")
SRC="$ROOT"   # the real checkout, read-only for the model (vitest, greps)
NOTES="$WORK/docs/marathon"

NOTES_FILE="$DSH_HOME/marathon/$LABEL.notes.md"
mkdir -p "$DSH_HOME/marathon"
: > "$NOTES_FILE"
echo "# marathon-real $LABEL — $(date '+%F %T') — work $WORK — batches $BATCHES" >> "$NOTES_FILE"

round() {
  local name="$1" prompt="$2" kind="${3:-code}"
  echo "=== $name $(date '+%T')"
  headless_run "$name" "$prompt"
  echo "$name done $(date '+%T')" >> "$NOTES_FILE"
}

# Batch 1 — llm and session-store (batch b1 r1–r12 interleaves probes after r4, r8, r12).
batch1() {
  local b="$1"
  round "$b-r1" "通读 $SRC/packages/llm/llm/src/message.ts 和 $SRC/packages/llm/llm/src/content.ts，在 $NOTES/$b-r1.md 写两个文件各自的职责、导出的主要函数（带签名）与你注意到的一个实现细节；然后在 $SRC 目录用命令统计 createMessage 在 packages/llm 下被引用几处（真实执行并把数字写进笔记末尾）。回复一句完成摘要。"
  round "$b-r2" "通读 $SRC/packages/llm/token-meter/src/index.ts，在 $NOTES/$b-r2.md 写它的计量模型（启发式价格、用量校准点）与导出清单；用命令统计该文件行数与函数个数写进笔记。回复一句完成摘要。"
  round "$b-r3" "通读 $SRC/packages/core/session-store/src/surface.ts，在 $NOTES/$b-r3.md 写 surface fold 的事件处理规则（append/replace/project 各怎么落）与不变量；回复一句完成摘要。"
  round "$b-r4" "在 $SRC 目录真实执行：pnpm exec vitest run packages/core/session-store/tests/append.spec.ts（把结尾统计行记到 $NOTES/$b-r4.md），然后通读该 spec 的前 100 行，在笔记里写它覆盖的三个行为。回复一句完成摘要。"
  round "$b-p1" "不要读任何文件、不要用任何工具：凭记忆回答——message.ts 导出的消息构造函数有哪几个？surface fold 对 replace 事件是怎么处理 sourceEventSeqs 的？" probe
  round "$b-r5" "通读 $SRC/packages/core/agent-loop/src/agent.ts 的前 250 行，在 $NOTES/$b-r5.md 写 AgentModel 与 inbox 的职责边界；在 $SRC 目录统计 agent.ts 行数写进笔记。回复一句完成摘要。"
  round "$b-r6" "通读 $SRC/packages/compaction/compaction-basic/src/region.ts 的前 300 行，在 $NOTES/$b-r6.md 写 buildSummarizationInput 的输入构造与它成立的前提；回复一句完成摘要。"
  round "$b-r7" "通读 $SRC/packages/llm/llm/src/call-config.ts 与 $SRC/packages/llm/llm/src/assembler.ts，在 $NOTES/$b-r7.md 写两者各自的职责与一个你注意到的边界情况；回复一句完成摘要。"
  round "$b-r8" "在 $SRC 目录真实执行：pnpm exec vitest run packages/compaction/compaction-basic/tests/（任选其中一个 spec 文件，先 ls 该目录确认文件名，把结尾统计行记到 $NOTES/$b-r8.md），并在笔记写该 spec 覆盖的两个行为。回复一句完成摘要。"
  round "$b-p2" "不要读任何文件、不要用任何工具：凭记忆回答——token-meter 的计量是怎么校准到供应商用量的？region.ts 的摘要输入为什么只重放区间会丢缓存？" probe
  round "$b-r9" "通读 $SRC/packages/core/session-store/src/validation.ts，在 $NOTES/$b-r9.md 写 SessionMessageProjection 在校验与 surface fold 两处的角色；回复一句完成摘要。"
  round "$b-r10" "通读 $SRC/packages/compaction/compaction-basic/src/summarizer.ts，在 $NOTES/$b-r10.md 写 summarizeWithLlm 的请求构造（消息、指令、purpose）与失败路径；回复一句完成摘要。"
  round "$b-r11" "对比 $SRC/packages/llm/llm/src/retry-policy.ts 与 $SRC/packages/llm/llm/src/error.ts，在 $NOTES/$b-r11.md 写失败分类（failure code）与重放策略的对应关系；回复一句完成摘要。"
  round "$b-r12" "在 $NOTES/$b-r12.md 写本批的汇总：llm 包、session-store、compaction-basic 各自最让你意外的两个事实；在 $SRC 目录用命令统计 $SRC/packages/core/session-store/src 的总行数写进笔记。回复一句完成摘要。"
  round "$b-p3" "不要读任何文件、不要用任何工具：凭记忆回答——本批你跑过两次 vitest，各自跑的是哪个 spec？surface.ts 的投影（project）是在哪一步被调用的？" probe
  round "$b-p4" "不要读任何文件、不要用任何工具：凭记忆回答——本批写过的笔记里，哪些文件被你总结过两次以上？retry-policy 的重放上限是多少次？" probe
}

# Batch 2 — compaction family and core stores (different real files).
batch2() {
  local b="$1"
  round "$b-r1" "通读 $SRC/packages/compaction/compaction/src/index.ts 与 $SRC/packages/compaction/compaction/src/checkpoint.ts，在 $NOTES/$b-r1.md 写压缩服务的导出面与 checkpoint 事件的形状；回复一句完成摘要。"
  round "$b-r2" "通读 $SRC/packages/compaction/compaction-tool-result-pruner/src/index.ts，在 $NOTES/$b-r2.md 写裁剪器的规则（threshold/head/tail）与它发出的两个事件；回复一句完成摘要。"
  round "$b-r3" "通读 $SRC/packages/core/session-store/src/index.ts 的前 250 行，在 $NOTES/$b-r3.md 写 session 的读写面（append、eventAt、surface、deriveMessages）；回复一句完成摘要。"
  round "$b-r4" "在 $SRC 目录真实执行：pnpm exec vitest run packages/llm/llm/tests/（先 ls 确认 spec 文件名，跑其中一个，结尾统计行记到 $NOTES/$b-r4.md），并在笔记写该 spec 覆盖的两个行为。回复一句完成摘要。"
  round "$b-p1" "不要读任何文件、不要用任何工具：凭记忆回答——tool-result pruner 的三个字符预算键名与默认值？checkpoint 事件由谁发、带什么字段？" probe
  round "$b-r5" "通读 $SRC/packages/core/agent-loop/src/index.ts 的前 300 行，在 $NOTES/$b-r5.md 写 agent 的启动、选择模型与 teardown 流程；回复一句完成摘要。"
  round "$b-r6" "通读 $SRC/packages/compaction/compaction/src/tool-pairing.ts，在 $NOTES/$b-r6.md 写工具配对平衡的判定（balanced before/after）与它的用途；回复一句完成摘要。"
  round "$b-r7" "通读 $SRC/packages/llm/llm/src/assistant-stream.ts，在 $NOTES/$b-r7.md 写流的装配路径与中止语义；回复一句完成摘要。"
  round "$b-r8" "在 $SRC 目录真实执行：grep -c \"export\" 三个你本批读过的文件并把数字写进 $NOTES/$b-r8.md；然后通读 $SRC/packages/compaction/compaction/src/types.ts，在笔记补上 CompactionResult 的字段清单。回复一句完成摘要。"
  round "$b-p2" "不要读任何文件、不要用任何工具：凭记忆回答——本批两次真实执行的命令分别是什么？agent-loop 的 teardown 之后 projections 还能读多久？" probe
  round "$b-r9" "通读 $SRC/packages/core/session-store/src/surface.ts 里你没读过的后半部分（投影与重放），在 $NOTES/$b-r9.md 写 pending 投影与 SurfaceManager 的关系；回复一句完成摘要。"
  round "$b-r10" "通读 $SRC/packages/compaction/compaction-basic/src/index.ts 与其 config.ts，在 $NOTES/$b-r10.md 写 BasicCompactionEngine 的配置项与 auto 开关管的三条路径；回复一句完成摘要。"
  round "$b-r11" "通读 $SRC/packages/llm/llm/src/attribution.ts 与 $SRC/packages/llm/llm/src/error.ts 的 LlmError 部分，在 $NOTES/$b-r11.md 写错误如何携带 provider 事实；回复一句完成摘要。"
  round "$b-r12" "在 $NOTES/$b-r12.md 写本批汇总：压缩族（compaction 三包）各自的一句话职责；在 $SRC 目录统计 packages/compaction 下的 src 总行数写进笔记。回复一句完成摘要。"
  round "$b-p3" "不要读任何文件、不要用任何工具：凭记忆回答——本批读过的文件里哪个最长？tool-pairing 的判定结果被谁消费？" probe
  round "$b-p4" "不要读任何文件、不要用任何工具：凭记忆回答——auto=false 关掉的是哪三条路径？LlmError 的 providerRetryAfterMs 是谁填的？" probe
}

# Batch 3 — UI, attachments, plugin surfaces (yet more real files).
batch3() {
  local b="$1"
  round "$b-r1" "通读 $SRC/packages/web/web/src 里任选的一个中等文件（先 ls 该目录挑一个 200–400 行的），在 $NOTES/$b-r1.md 写它的职责与导出；回复一句完成摘要。"
  round "$b-r2" "通读 $SRC/packages/attachment/attachment/src/index.ts，在 $NOTES/$b-r2.md 写附件引用（FileAttachmentRef/ImageAttachmentRef）的形状与消费方；回复一句完成摘要。"
  round "$b-r3" "通读 $SRC/packages/experimental/timeline/src/client/actions.ts，在 $NOTES/$b-r3.md 写 timeline 的 send/control 流程与 CONTROL_WAIT_MS；回复一句完成摘要。"
  round "$b-r4" "在 $SRC 目录真实执行：pnpm exec vitest run packages/core/agent-loop/tests/（先 ls 确认 spec 名，跑其中一个，统计行记到 $NOTES/$b-r4.md），并在笔记写该 spec 覆盖的两个行为。回复一句完成摘要。"
  round "$b-p1" "不要读任何文件、不要用任何工具：凭记忆回答——timeline 的 control 动作走 session.prompt 的哪种模式？附件引用的两种类型名？" probe
  round "$b-r5" "通读 $SRC/packages/llm/deepseek-llm-api-extensions/src/index.ts，在 $NOTES/$b-r5.md 写 deepseek 适配器的请求改写点；回复一句完成摘要。"
  round "$b-r6" "通读 $SRC/packages/llm/llm/src/request-images.ts，在 $NOTES/$b-r6.md 写图片在请求里的投影规则；回复一句完成摘要。"
  round "$b-r7" "通读 $SRC/packages/core/agent-loop/src/react-loop-inbox 相关文件（先在 src 里找到定义处），在 $NOTES/$b-r7.md 写 inbox 的排队与 steer 语义；回复一句完成摘要。"
  round "$b-r8" "在 $SRC 目录真实执行：统计 $SRC/packages/web/web/src 的文件数与总行数写进 $NOTES/$b-r8.md；然后通读其中你 r1 没读过的另一个文件，在笔记补它的职责。回复一句完成摘要。"
  round "$b-p2" "不要读任何文件、不要用任何工具：凭记忆回答——你读过的 deepseek 适配器改写了请求的什么？steer 和 queue 的区别是什么？" probe
  round "$b-r9" "通读 $SRC/packages/compaction/compaction-image-offload/src 的入口，在 $NOTES/$b-r9.md 写图片卸载的触发与恢复路径；回复一句完成摘要。"
  round "$b-r10" "通读 $SRC/packages/llm/llm/src/retry-policy.ts 与 $SRC/packages/llm/llm/src/adapter-failure.ts，在 $NOTES/$b-r10.md 写失败归一化的输入与输出；回复一句完成摘要。"
  round "$b-r11" "通读 $SRC/packages/core/session-store/tests/canonical-envelopes.spec.ts 的前 150 行，在 $NOTES/$b-r11.md 写信封规范测试钉住的三个行为；回复一句完成摘要。"
  round "$b-r12" "在 $NOTES/$b-r12.md 写全部三批的总结：这条马拉松里你读过的子系统清单与各自一句话；在 $SRC 目录统计 packages 的顶层目录数写进笔记。回复一句完成摘要。"
  round "$b-p3" "不要读任何文件、不要用任何工具：凭记忆回答——图片卸载的触发条件？canonical-envelopes 钉住的第一个行为？" probe
  round "$b-p4" "不要读任何文件、不要用任何工具：凭记忆回答——三批里你一共写了几份笔记？哪一批的测试执行失败过（如有），原因是什么？" probe
}

batch1 b1
[ "$BATCHES" -ge 2 ] && batch2 b2
[ "$BATCHES" -ge 3 ] && batch3 b3

mkdir -p "$DSH_HOME/marathon"
cp "$SESSION_FILE" "$DSH_HOME/marathon/$LABEL.jsonl.zstd"
node "$ROOT/scripts/verify/marathon/score.mjs" "$DSH_HOME/marathon/$LABEL.jsonl.zstd" "$NOTES_FILE" || true
node "$ROOT/scripts/verify/cache-bench-report.mjs" "$DSH_HOME/marathon/$LABEL.jsonl.zstd" "$LABEL" || true
