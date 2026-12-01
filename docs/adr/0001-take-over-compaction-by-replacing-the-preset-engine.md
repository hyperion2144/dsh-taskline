# 接管压缩：替换 preset 内的引擎挂载，继承 BasicCompactionEngine

taskline 不使用 DSH 原生的自动压缩，也不与之并行，而是接管它：继承 `BasicCompactionEngine`，以 `auto:false` 构造（关掉原生的三条自动路径），覆写 `compactIfNeeded` / `compactNow` / `compactRegion` 实现按单元折叠的策略；摘要生成与提交事务复用继承的 `summarize()` 与导出的 `compactSurfaceRegion`，事件形状保持 DSH 标准，聊天节点、统计、token-meter 影子价格、轨迹等下游无需改动。挂载方式是在宿主侧用 cordis 的 `internal/config` 全局 hook，把每个 agent preset 里的 `@deepseek-ai/dsh-compaction-basic` 行改名为 taskline 引擎包，并给自己的 patch 加排序门闩保证 hook 先于 preset 解析注册；host 平面的原生行同样 `auto:false`。

## Considered Options

- **修改 DSH 源码，给 preset 加可配置的引擎名或策略钩子**：最干净，但 taskline 是插件，不能改宿主。
- **整行覆盖 `preset-standard` 的 config**：同样不改宿主，但要重述整张 plugins 列表，DSH 每次升级都会漂移。
- **在 preset 里并列挂第二行提供 `compaction`**：`isolate: { compaction: true }` 是 group 行上的 entry-local realm，并列行会落进另一个 realm，不会顶替。
- **保留原生自动压缩，只在其上做任务裁边**（v0.1 的做法）：两套引擎各自折叠、互相不认边界，且原生的溢出恢复会切穿任务区间。

## Consequences

- 依赖 cordis 的 `internal/config` 内部事件而非公开 API：`engines.dsh` 锁定版本范围，升级 DSH 时这一项必须回归。
- 门闩服务必须常开：若它随引擎一起被停用，preset 会一直等待、永远不激活。
- 被改名的行会被 loader 写回 entry options（内存态），与「整行覆盖 preset」互斥，只能取其一。
