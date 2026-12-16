# ADR 0015：触发照搬 billion-context 的 decideNudge

- 状态：已采纳（2026-12-10），取代 [ADR 0013](0013-compress-conditions-follow-billion-context.md) 与 [ADR 0010](0010-folding-follows-growth.md) 的「推荐集先行」
- 关联：[ADR 0016](0016-tiered-summaries-follow-billion-context.md)（三层摘要）、[ADR 0017](0017-protection-is-the-task-or-the-recent-zone.md)（两级保护区）、[ADR 0018](0018-settings-share-billion-context-names-and-defaults.md)（设置同名同默认）
- 源码对照：`billion-context/kernel/src/compress.ts` 的 `decideNudge`（#8153 带宽分母、`resolveAdaptiveGrowth`、`resolveMinPressureBenefit`、幻影压力守卫 `requireUsageSampleForPressure` / `maxEstimateHoldRounds`、一级折不动 `t1HarvestStall` / `STALL_HARVEST_RATIO 0.5`）、`kernel/src/config.ts` 的默认值

## 背景

ADR 0013 定下的触发链有两处是我们自己的规则：一步取「可用窗口的 35%」（为了让一条人造基准的命中率过 95%），以及 `autoFold`（提示没人理由引擎折一步）。35% 的推导基准后来被证伪：45 轮各读一个 54k tokens 的文件，每个请求新增约 8.6k tokens——真实会话（本机四个大日志实测）每个请求只新增约 1k tokens，中位数 600–1,100，命中率 97.7–98.8% 不需要抬高上下文来凑。用户裁定：去掉自创规则，压缩机制以 billion-context 为准；硬折叠保留（这是 taskline 的兜底，bili 没有）。

## 决定

每一步的判断顺序（`policy/decide.js` 的 `decideNudge`）：

1. **硬折叠**：总量 ≥ 硬线 → 引擎折到线以下（ADR 0009 阶梯不变）。硬线 = min(85% × 窗口, 95% × 可用窗口)——比例沿用原值，另加 5% 余量防止请求超窗；这是唯一看可用窗口的线。
2. **压力带**（占用 ≥ 75%，≥ 95% 时紧急语气）：绕过增长门与节奏，三层里取体量最大的一层，体量 ≥ max(5000, 1% × 窗口) 才提醒（`minPressureBenefitTokens`）。
3. **升级带**（占用 70%–75%）：二级或三级体量 ≥ 一级门槛的一半就指向蒸馏层，大者胜平（#8153）。
4. **增长门**：增长 ≥ max(20000, 45% × 50000) = 22500 时，依次判 一级可折量 ≥ 50000 → 一级；一级摘要合计 ≥ 75000 且大于一级可折量 → 二级；二级摘要合计 ≥ 75000 且大于前两者 → 三级；块数量达 `tier2Trigger`/`tier3Trigger` 也可触发（bili 现值等于关）。同一层距上次提醒不足 22500 不重复（每层节奏）。
5. **首次现成体量**（#194）：从没提示过、占用 ≥ 45%、可折量 ≥ 增长门 → 直接提醒（带现成历史开场的会话不等增长）。

**两个分母**（bili #8153 的现行规则）：占比（75%/70%/95%/45%）看模型窗口；硬折叠看真实的墙（窗口减请求预留的输出）。

**增长**的参照是只下移的水位：挂着的提示取提示时的水位，否则取上次提示以来的最低点（`nudgeState.levelAfter`，成功折叠后清零、在新水位重建）——对应 bili 的 low-water mark（`compress.ts` #3674）。

**幻影压力守卫**：压力带判定遇到估算级读数（表面上最新一条 assistant 消息不带用量——一轮的第一个请求之前、被中断之后）时，连续不超过 `maxEstimateHoldRounds`（默认 2）步先不提醒；从不回传用量的会话靠兜底步数照常动手。

**一级折不动**（#5698）：提醒后那次折叠折掉的量 < 提醒时一级可折量的一半 → 标记；标记期间体量达标的蒸馏层先于一级触发，压力带里某蒸馏层付得起最小收益时一级不参与；产生过二层以上的块即清除。从现有记录推导（`t1StallOf`），不新增持久化状态。

**模型自决**（`nudgeModelDecided`，默认关）：一级提醒先在对话自己的缓存前缀上发一次 200 tokens 的旁路请求问「现在压缩是否划算」，严格 JSON `{"worthwhile": true}` 才提醒；紧急档与二、三级跳过提问（`fold/summarizer.js` 的 `instruction`/`outputTokens` 覆写 + `worthwhileOf`）。

**提示信用**（`requireNudge`，默认关）：`compress` 只能回应最近 20 个模型轮内出现过的提示；折叠成功不消耗信用。

**删除**：`autoFold` 与「下一轮开头再提醒一次」（bili 语义：上一条还在上下文里就不追加）；硬线以下的引擎自动折叠整体移除，`#foldUnits` 只服务于硬线与 `/compact`；「提示挂着时只收推荐集」的限制删除——折什么是模型的判断。

**提示文案**照 bili 的 `renderNudgeText`：效率提醒开头（不报占用比例）、压缩哲学一段、上下文构成行（system/工具/摘要/文本 + 自上次提示增量）、摘要规格或蒸馏/浓缩规则、可折单元清单从旧到新全列（id、标题、tokens、seq）、ONE call 提示。**推理块丢弃**（bili 的 `reasoning.drop`）不做：DSH 的请求内容是会话日志的纯函数，assistant 消息不能原位替换（见 [ADR 0020](0020-block-ops-rewrite-and-retire-the-checkpoint.md) 的宿主限制清单）。

## 代价

- 输出预留大的路由上，上下文到不了窗口的 75%，压力带与紧急提醒不出现，只有增长门与硬折叠。由路由配置决定。
- 模型一直不理提醒时，涨到硬线由引擎折，那一次摘要按未命中价付——marathon 统计触发次数。
- 固定 50k 增长门在 200k 窗口上意味着提示落在占用 40% 上下、每 2–3 轮一次；与 bili 的设计一致，不再为个别窗口调比例。
