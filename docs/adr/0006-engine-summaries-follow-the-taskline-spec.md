# 0006 引擎摘要也按 taskline 摘要规格写

日期：2026-12-04　状态：已采纳

## 背景

v0.2 的引擎折叠一直调 `super.summarize`（DSH 自带压缩器），只在输入末尾附一句单元标签。正文来自 DSH 的固定指令 `COMPACTION_INSTRUCTION`：要求「Output EXACTLY the Markdown structure below」的八段（Primary Request and Intent / Key Technical Concepts / Files and Code / …），它是模块级常量，不能传参替换。于是同一个上下文里两种格式并存：模型经 `compress` 写的是四段规格，引擎写的是八段；再折叠时八段指令还要求把已有的 `<compacted-summary>` 合并成「一份同样结构的摘要」，把模型写的四段摘要改写成八段——二次损失。

另一个实测问题：规格只有比例（5%–15%）没有内容清单，模型实际写得更薄（21k tokens 的单元写 208 tokens，1%），而 `compress` 没有任何反馈。

## 决策

1. **引擎自己发摘要请求，不再调 `super.summarize`。** 结构照搬 DSH 的 `summarizeWithLlm`：重放对话前缀（系统头 + 被折叠区间），最后追加一条指令作为末尾的 user 消息，`purpose: 'compaction'`，只保留文本块，再用 `frameSummary` 包起来——前缀不变所以 KV 缓存照常复用；路由取配置的 summarization 对，否则会话当前路由，`maxTokens` 走 modelPolicies 覆盖；完成原因的失败判定与 DSH 一致。唯一不同的是最后一条指令：摘要规格 + 单元标签 + 「不调工具、不提压缩、已有检查点并入同四段」三条规则。引擎自动折叠、提示超时折叠、`/compact`、再折叠与模型摘要因此是同一种格式。
2. **详细度靠必写清单，不靠比例。** 四段里各加必写项（有关键事实：带行号的路径、命令与配置值、报错与修复、怎么验证的；决策与理由、用户的纠正 / 偏好 / 约束；要求了没做完的、等用户拍板的问题、下一步）。
3. **篇幅按需要，不算比例。** 标题原本就写着「不算比例」，第一版却给了按比例算的目标：不少于 5k tokens 的单元不少于 5%、约 5%–15%，不到 3% 的摘要在折叠前拒绝（见下面 2026-12-09 的补充）。成功的返回里每个单元带 `ratio`。2026-12-10 起连「不比原文短」与每个单元的上限也取消，长度只由 50–20,000 字兜底（[ADR 0013](0013-compress-conditions-follow-billion-context.md)）。

## 补充（2026-12-05）：摘要请求带上会话自己的推理档位

实测：引擎摘要请求不带 `reasoningEffort`，DSH 适配器回落到 provider 的 `reasoning`（未配置即缺省），pi-ai 于是发 `thinking: { type: "disabled" }`；MiniMax-M4 拒绝这种请求（`requires adaptive thinking; thinking.type="disabled" (including reasoning.effort=none) is not allowed (2013)`），引擎自动折叠于是在每个候选单元上各失败一次。DSH 自带的摘要器同样不带档位，所以这是宿主在 M4 上的通病，不是 taskline 独有；taskline 的做法是让摘要请求沿用会话当前请求的 `reasoningEffort`（`session.requestHeader().config.reasoningEffort`，否则 `agent.options.reasoningEffort`）——同一条路由、同一个档位，前缀缓存也照旧。

## 补充（2026-12-09）：只给上限，不设下限

按比例定的下限在费用基准里反过来了。基准的负载是每轮读三个 1.35 万 tokens 的编号散文文件——读进来、回一句 ok，没有要记的东西。目标 5–15% 与「不到 3% 拒绝」逼着模型为没有信息的原文凑篇幅：200k 基准 r33 的模型摘要停在原文的 8–12%（15.7 万 tokens 输出，占全部输出 tokens 的八成），换模型后 r34 的推理里直接在权衡「再描述一遍行号区间凑到 1900–2100 tokens」「把用户指令原文再抄一遍？不要重复」；被拒绝的还要重写一遍，同样的输出再付一次。输出按输入的四倍计价，这是 200k 上最大的一笔可控成本。

billion-context 的做法是提示词里的第一原则：「Compress by need, not by percentage」——篇幅由要记的内容决定，靠必写清单保证不丢细节，不靠比例。改为：

- 摘要规格只说「篇幅跟着要记的内容走，每一行都要有存在的理由；一个单元通常 150–800 tokens；没有要记的内容时一两句写清读了什么、有没有结论」。
- 压缩提示曾随每个单元给**上限**（`summaryCeiling`：小于 2000 tokens 的单元是它的一半，其余是它的 5%、夹在 600–4000 之间）；2026-12-10 起不再给，也不拿摘要与原文比长短（[ADR 0013](0013-compress-conditions-follow-billion-context.md)）。
- `compress` 不再因「不到原文的某个比例」拒绝；当时保留的「不比原文短」也于 2026-12-10 取消（[ADR 0013](0013-compress-conditions-follow-billion-context.md)）。

详细度仍由必写清单保证：有路径、命令、报错、决策的单元，清单要求它们必须在摘要里；读进来的语料没有这些，写一两句就是对的。

## 后果

- DSH 升级若改 `summarizeWithLlm` 的请求形状（工具历史、`purpose`、完成原因），这里要跟着改；引擎单测覆盖指令内容、路由、`maxTokens` 覆盖与截断失败，headless 挂载检查覆盖真实调用。
- `BlockAssembler / LlmError / contentHasImage` 由 engine.js 以对象传入（与事务的 `platform` 同一做法），摘要器模块在没有宿主的测试环境里可跑。
- 篇幅不做事后校验：两个写者由同一份规格约束；`compress` 只校验 50–20,000 字（2026-12-10 起，[ADR 0013](0013-compress-conditions-follow-billion-context.md)）。

## 补充（2026-12-10）：重放的是到区间末尾的前缀

决定第 1 条里的「重放对话前缀（系统头 + 被折叠区间）……前缀不变所以 KV 缓存照常复用」只对紧跟系统头的区间成立。taskline 的区间多数在表面中段，只重放区间的请求在系统头之后就不是对话的前缀，供应商把整个区间按未命中价重新计一遍（r55 的 200k 基准：17 次引擎折叠的摘要请求 2.41 元）。现在请求重放到区间末尾，指令里指出区间的起点；专用摘要模型、溢出恢复、输出余量不够时仍只发区间（[ADR 0014](0014-summary-requests-replay-through-the-span.md)）。
