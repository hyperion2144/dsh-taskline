# 0006 引擎摘要也按 taskline 摘要规格写

日期：2026-12-04　状态：已采纳

## 背景

v0.2 的引擎折叠一直调 `super.summarize`（DSH 自带压缩器），只在输入末尾附一句单元标签。正文来自 DSH 的固定指令 `COMPACTION_INSTRUCTION`：要求「Output EXACTLY the Markdown structure below」的八段（Primary Request and Intent / Key Technical Concepts / Files and Code / …），它是模块级常量，不能传参替换。于是同一个上下文里两种格式并存：模型经 `compress` 写的是四段规格，引擎写的是八段；再折叠时八段指令还要求把已有的 `<compacted-summary>` 合并成「一份同样结构的摘要」，把模型写的四段摘要改写成八段——二次损失。

另一个实测问题：规格只有比例（5%–15%）没有内容清单，模型实际写得更薄（21k tokens 的单元写 208 tokens，1%），而 `compress` 没有任何反馈。

## 决策

1. **引擎自己发摘要请求，不再调 `super.summarize`。** 结构照搬 DSH 的 `summarizeWithLlm`：重放对话前缀（系统头 + 被折叠区间），最后追加一条指令作为末尾的 user 消息，`purpose: 'compaction'`，只保留文本块，再用 `frameSummary` 包起来——前缀不变所以 KV 缓存照常复用；路由取配置的 summarization 对，否则会话当前路由，`maxTokens` 走 modelPolicies 覆盖；完成原因的失败判定与 DSH 一致。唯一不同的是最后一条指令：摘要规格 + 单元标签 + 「不调工具、不提压缩、已有检查点并入同四段」三条规则。引擎自动折叠、提示超时折叠、`/compact`、再折叠与模型摘要因此是同一种格式。
2. **详细度靠必写清单，不靠比例。** 四段里各加必写项（有关键事实：带行号的路径、命令与配置值、报错与修复、怎么验证的；决策与理由、用户的纠正 / 偏好 / 约束；要求了没做完的、等用户拍板的问题、下一步）。
3. **篇幅给目标，不算比例。** 不少于 5k tokens 的单元：不少于 5%、约 5%–15%；压缩提示给每个单元直接标目标篇幅（`写 1073–3218 tokens`）。`compress` 对大单元不到 3% 的摘要**在折叠前拒绝**并附目标篇幅——单元保持可折，模型同一轮重写；成功的返回里每个单元带 `ratio`。

## 补充（2026-12-05）：摘要请求带上会话自己的推理档位

实测：引擎摘要请求不带 `reasoningEffort`，DSH 适配器回落到 provider 的 `reasoning`（未配置即缺省），pi-ai 于是发 `thinking: { type: "disabled" }`；MiniMax-M4 拒绝这种请求（`requires adaptive thinking; thinking.type="disabled" (including reasoning.effort=none) is not allowed (2013)`），引擎自动折叠于是在每个候选单元上各失败一次。DSH 自带的摘要器同样不带档位，所以这是宿主在 M4 上的通病，不是 taskline 独有；taskline 的做法是让摘要请求沿用会话当前请求的 `reasoningEffort`（`session.requestHeader().config.reasoningEffort`，否则 `agent.options.reasoningEffort`）——同一条路由、同一个档位，前缀缓存也照旧。

## 后果

- DSH 升级若改 `summarizeWithLlm` 的请求形状（工具历史、`purpose`、完成原因），这里要跟着改；引擎单测覆盖指令内容、路由、`maxTokens` 覆盖与截断失败，headless 挂载检查覆盖真实调用。
- `BlockAssembler / LlmError / contentHasImage` 由 engine.js 以对象传入（与事务的 `platform` 同一做法），摘要器模块在没有宿主的测试环境里可跑。
- 过薄拒绝只在 `compress` 路径生效；引擎摘要由同一份规格约束，不做比例校验（引擎的摘要本来就可能偏短，拒绝它只会让折叠失败）。
