# dsh-taskline

![Taskline：让任务拥有对话，按归因单元折叠上下文](docs/hero.svg)

<sub>头图吉祥物原图来自 [dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（MIT License）。</sub>

任务由官方 Timeline 插件（`@deepseek-ai/dsh-timeline`）拥有，taskline 负责把对话归属到这些任务上，并接管 DeepSeek Harness 的上下文压缩：折叠只发生在有明确归属的单元上，任务之间的内容也能被压缩，但不为此伪造任务。

- 折叠：模型驱动 `compress`（写摘要或丢弃式折叠）、`recall` 取回原文、大工具结果到货即入库、引擎硬线接管；界面与提示词中英双语，跟随 DSH 的语言设置。
- 任务纪律：同一时间只有一个任务进行中、切换先暂停、做完当轮设 done 并写备注；守卫拒绝破坏归属的 Timeline 调用，违规在状态行点名。
- 自动启用：安装后首次启动自动选中官方 Timeline 包（只试一次，用户关闭后不再改写）；Timeline 未启用时进入降级状态，对话按间隙折叠。

- 规格：[docs/spec-v0.2.md](docs/spec-v0.2.md)（v0.1 规格见 [docs/spec-v0.1.md](docs/spec-v0.1.md)，实现未发布，已被取代；0.3.0 的 Timeline 适配方案见 [ADR 0022](docs/adr/0022-timeline-owns-tasks-taskline-folds.md)）
- 术语：[GLOSSARY.md](GLOSSARY.md)；决策：[docs/adr/](docs/adr/)
- 研究：[docs/research/](docs/research/)
- UI 原型：[docs/prototypes/ui-v0.1.html](docs/prototypes/ui-v0.1.html)
- UI：任务列表与折叠徽标直接呈现在官方 Timeline 面板上（同 key 高优先级覆盖，保留官方全部能力与样式）；设置页沿用 DSH timeline 插件的设计语言（同一套 `--dsw-*` 语义色与状态色）。
- 插件详情：[docs/DETAIL.zh.md](packages/dsh-taskline/docs/DETAIL.zh.md)

状态：0.3.0（Timeline 适配）实施完成，PR 待发；0.2.0（任务驱动压缩，PR #43）随本分支一并交付。

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
