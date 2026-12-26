# ADR 0008：模型写的摘要在上下文里只存在一次

- 状态：已采纳（2026-12-08）

- 2026-12-10 注：本文「验证」一节引用的场景脚本（headless-*、cache-bench.sh）已随 [ADR 0015](0015-triggers-follow-billion-context-decide-nudge.md) 退役，行为验收移至 `scripts/verify/marathon/`；正文作为当时的记录保留。
- 关联：[ADR 0003](0003-recall-appends-never-restores.md)（取回只追加）、[ADR 0007](0007-fold-in-as-few-replacements-as-possible.md)（替换次数就是成本）、规格 E「事务」、基准 [`docs/benchmarks/cache-and-cost.md`](../benchmarks/cache-and-cost.md)

## 背景

`compress` 调用的参数里带着模型写的每一份摘要；折叠落定后，同一份摘要又作为检查点出现在上下文里。此后每个请求都带着两份。费用基准（45 轮 × 3 文件，MiniMax-M3.1-Flash）里，`compress` 的参数累计 25–64 万字符，这些摘要直到调用所在的那一轮被折掉之前，一直在上下文里重复占用并按 tokens 计费。

用户的要求：「工具调用的参数和压缩后的内容在上下文里必须只能存在一个。」

## 决定

用 DSH 的消息投影（message projection）：

- `compress` 每段落定后追加一条释放记录 `plugin:taskline/release`（`{ callSeq, callId, units }`，log-only）。
- 引擎在 `sessions` 服务上注册投影（`registerMessageProjection`）：对这条记录点名的那条 assistant 消息，把调用参数里已点名的 `summary` 键去掉，条目只留 `unitId`（2026-12-10 起；此前显示为 `[folded]` 占位，模型会照抄它，见 [ADR 0013](0013-compress-conditions-follow-billion-context.md)）。投影定义是进程级稳定对象，注册在根作用域：session-store 按对象引用记住会话用过的投影，插件热重载、升级或停用时不能把它从注册表撤走，否则使用过投影的活会话会拒绝读取。
- 不新增检查点、不新增节点、不替换任何内容：surface 不变，日志里的原参数不动。
- 投影是宽松的：目标不在当前 surface 上、不是带这个 `callId` 的 assistant 消息、参数不是 JSON、数据畸形——一律不改。投影抛错会让整个会话无法加载，坏记录的代价只是不生效。
- 只释放「这次调用写的、已经折掉」的单元。`skipped` / `rejected` 的摘要不释放：它们没有检查点副本，模型要据此在同一轮改写。
- 原始 JSON 字符串与已解析的参数两种形状都保持原样；解析过的参数先复制再改，不动日志对象。
- 在未加载插件的新进程里打开会话：这是 ignorable 的插件记录，宿主忽略它，原参数回到上下文，会话照常打开。`recall`、折叠页、折叠记录读的都是日志，不受影响。
- 被释放的调用位于折叠点之后：下一个请求从折叠点起本就未命中，投影不增加重计费。

## 代价

- 模型在后续步骤里看到的历史调用不再带这份摘要；检查点那一份仍在，信息不丢。
- 多一类记录和一个进程级投影注册：引擎宿主在根上下文注册一次，热重载时复用同一对象，不再重复注册。

## 不采用的方案

- 折叠后用一步事务把 `compress` 这一步（调用消息 + 工具结果）换成一条短检查点：多一个压缩节点，用户不接受。
- 原位改写调用消息：DSH 只允许 user / tool 消息做位置替换，`assistant/message` 带 `sourceEventSeqs` 会被会话校验直接拒绝。
- 把摘要挪出工具参数、改走注入通道：解决不了「参数里那份还在」。

## 验证

- 单测：投影（点名 / 未点名 / 两条记录链式叠加 / 两种参数形状 / 各种畸形输入）、`callMessageOf`。
- headless：`scripts/verify/headless-small.sh` 末尾的 `assert-released.mjs` 离线重放宿主的消息投影，断言每份模型写的摘要在请求历史里恰好出现一次、调用里不再带这份摘要。
