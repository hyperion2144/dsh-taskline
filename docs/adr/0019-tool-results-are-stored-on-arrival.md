# ADR 0019：工具结果到货即入库（CCR 默认开）

- 状态：已采纳（2026-12-10；用户裁定默认开，与 bili 代理模式一致）
- 关联：[ADR 0018](0018-settings-share-billion-context-names-and-defaults.md)（`compress.ccr` 设置）、[ADR 0003](0003-recall-appends-never-restores.md)（recall 只追加）
- 源码对照：`billion-context/kernel/src/ccr.ts`（store-on-arrival、replace-once-at-arrival、`RETRIEVE_INLINE_TOKENS_DEFAULT 4000`、`maxHeadChars 96`）

## 背景

bili 代理模式对大工具结果有两层处理：CCR（内容缓存与回取）把 ≥ 4000 tokens 的结果在**到货时**存进会话旁路，可见副本换成确定性占位（种类、大小、首段摘录、取回指针），模型用取回工具拿原文。占位只写一次，之后字节永不再变——前缀缓存稳定。taskline 原来的对应物是 `fold.pruneToolResults`（线下按轮次裁剪中段），位置受轮次与任务状态约束，语义与 bili 不同。用户裁定：CCR 默认开，替代裁剪。

## 决定

1. **到货即入库，位置无关**（`policy/ccr.js` 的 `storeToolResults`）：硬线以下的每步开头，≥ `minToolTokens`（4000，校准计价）的**纯文本**工具结果，表面原位替换为占位符（工具名、tokens、首 `maxHeadChars` 字符、`recall({unitId:"ccr-<seq>"})` / `taskline_retrieve` 指针），原文留在日志。含非文本块（图片/文件）的结果跳过。
2. **replace-once**：已入库的 seq（`tree.ccrs` + `tree.prunes`）不再处理——占位字节不再变，前缀缓存稳定（bili 的 replace-once-at-arrival）。
3. **排除清单**：taskline 自家工具（task_tree/task_tasks/task_read/compress/recall/taskline_retrieve）、`compress.protectedTools`、`compress.ccr.excludeTools` 的结果不入库。
4. **取回**：`recall({unitId:"ccr-<seq>"})` 与 query-only 搜索都解析 `ccr-<seq>`（语料并入）；新工具 `taskline_retrieve({unitId, offset?})` 把原文按页作为本次调用的结果返回（超 `retrieveInlineTokens` 按页）。
5. **硬线阶梯与溢出恢复照旧跑裁剪**（DSH 自带的工具结果裁剪器），`fold.pruneToolResults` 开关删除——线下由 CCR 接管。
6. 事件：`op:'ccr'` 记录（events.js/fold.js `tree.ccrs`），替换走 `compaction/prune` 影子 + `tool/result` replace 两事件舞步（与裁剪同构，`sourceEventSeqs` 指回原文）。

## 代价

- CCR 占位比裁剪占位长一点（含首段摘录与指针），但一次写入永不重写；裁剪的中段截断在 bili 里是紧急截断的角色，我们由硬线阶梯承担。
- 到货即入库不看轮次与任务归属：开放任务读的大文件在下一步也被占位化。这就是 bili 的语义（占位含首段，模型判断要不要取回）；任务摘要保留要点由折叠路径负责。
