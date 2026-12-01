# 取回只追加，不替换、不恢复

取回已折叠的原始内容时，把原文或命中片段作为新消息追加到上下文尾部，被折叠的位置保持替换状态。只有折叠才替换上下文。原因是恢复会让前缀失效、打掉模型缓存，而且 DSH 的 surface 操作只有追加与替换两种，没有恢复；原始事件始终留在会话日志里，按 seq 范围即可读出。追加的内容是普通上下文，随后随所在区域一起折叠；超过上限的单元要求带查询、只取片段。

## Considered Options

- **把折叠区域恢复成原文**（bili 的 decompress）：破坏前缀缓存，且宿主没有恢复操作，需要自己重写整段替换事务。
- **取回的内容永久豁免折叠**：取回几次就把窗口撑爆。

## 补充（2026-12-05）：取回的内容由工具直接返回

实测：最初 `recall` 在工具调用执行中直接 `session.append('user/message')`，这一行落在 assistant 的 tool-call 与 harness 随后提交的 tool-result 之间；MiniMax 的 Anthropic 兼容端点对此后的每个请求都返回 400（2013）「tool call result does not follow tool call」，直到这一行被折叠或会话被回退（OpenAI 兼容端点不报错，所以只在 MiniMax 上暴露）。

现在命中的原文作为 `recall` 工具的结果返回（`{ unitId, passages, chars }`），由宿主追加为 tool/result，天然排在工具调用之后；`recall` 事件仍在调用时写入。中间曾为此加过「待注入队列 + 下一步 pre-step 注入」，那只是保住了「追加一行消息」的旧形状——工具结果本来就在正确的位置，所以一并删掉。
