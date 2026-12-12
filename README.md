# dsh-taskline

![Taskline：让任务拥有对话，按归因单元折叠上下文](docs/hero.svg)

<sub>头图吉祥物原图来自 [dsh-pet](https://github.com/PC2005-cloud/dsh-pet)（MIT License）。</sub>

把会话时间线切成有归属的区域（任务与间隙），并以此为基础接管 DeepSeek Harness 的上下文压缩：折叠只发生在有明确归属的单元上，任务之间的内容也能被压缩，但不为此伪造任务。

- 规格：[docs/spec-v0.2.md](docs/spec-v0.2.md)（v0.1 规格见 [docs/spec-v0.1.md](docs/spec-v0.1.md)，实现未发布，已被取代）
- 术语：[GLOSSARY.md](GLOSSARY.md)；决策：[docs/adr/](docs/adr/)
- 研究：[docs/research/](docs/research/)
- UI 原型：[docs/prototypes/ui-v0.1.html](docs/prototypes/ui-v0.1.html)
- UI：右栏「任务 / 折叠」两页、输入区 dock、工具卡与设置页沿用 DSH timeline 插件的设计语言（同一套 `--dsw-*` 语义色与状态色）；界面与提示词中英双语，跟随 DSH 的语言设置（`locale/`）。
- 插件详情：[docs/DETAIL.zh.md](packages/dsh-taskline/docs/DETAIL.zh.md)

状态：v0.2 规格已定（issue #30），实施中。

[![](https://img.shields.io/badge/powered_by-dsh-4D6BFE?style=flat-square&logo=deepseek&logoColor=white)](https://github.com/deepseek-ai/deepseek-harness)
