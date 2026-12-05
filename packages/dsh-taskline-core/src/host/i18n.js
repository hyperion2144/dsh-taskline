/**
 * Host-side texts, English and Chinese: tool descriptions, the tracking prompt,
 * the per-step state, the nudge, the summary spec and the automatic-turn message.
 * The host picks the language from `currentLanguage()`: the locale the client
 * synced over RPC, else the DSH locale setting when it is not `auto`, else en.
 */
const LOCALE_KEY = Symbol.for('dsh-taskline.locale')
const PREFERENCE_KEY = Symbol.for('dsh-taskline.localePreference')

/** Remember the DSH `locale` setting so `auto` can fall back to the synced UI language. */
export function setLocalePreference(preference) {
  globalThis[PREFERENCE_KEY] = typeof preference === 'string' ? preference : 'auto'
}

/** Fill `{name}` placeholders in a template. */
export function fill(template, params = {}) {
  return String(template).replace(/\{(\w+)\}/g, (match, name) => (name in params ? String(params[name]) : match))
}

/** Remember the UI language for host texts (called by the RPC `locale` method). */
const listeners = new Set()

export function publishLocale(active) {
  const language = normalizeLanguage(active)
  if (language === null || language === globalThis[LOCALE_KEY]) return
  globalThis[LOCALE_KEY] = language
  for (const listener of [...listeners]) {
    try {
      listener(language)
    } catch {
      // a listener failing must not stop the others
    }
  }
}

/** Run `listener` when the UI language changes; returns the unsubscribe. Tool
 * descriptions are strings fixed at registration, so hosts re-register on change. */
export function onLocaleChange(listener) {
  listeners.add(listener)
  return () => { listeners.delete(listener) }
}

/**
 * @param preference the DSH `locale` setting ('auto', 'zh-CN', 'en', …) if known
 * @returns 'zh' or 'en'
 */
export function currentLanguage(preference = globalThis[PREFERENCE_KEY]) {
  const synced = globalThis[LOCALE_KEY]
  const fromSetting = normalizeLanguage(preference)
  if (fromSetting !== null && preference !== 'auto') return fromSetting
  return synced ?? 'en'
}

function normalizeLanguage(value) {
  if (typeof value !== 'string') return null
  const lower = value.toLowerCase()
  if (lower.startsWith('zh')) return 'zh'
  if (lower.startsWith('en')) return 'en'
  return null
}

const en = {
  tools: {
    task_tree: "Read this session's task tree. Each session has exactly one tree; it exists implicitly and tasks are added with task_tasks.",
    task_tasks:
      'Create or edit tasks in one batch. A patch without id creates a task (title required; parentTaskId makes it a child); status "pending" plans it (created, not started). A patch with id edits it: title, description, note, details, done [completed, total], status. status "active" on a planned task starts it (its span begins there); done/retired closes the task explicitly; an open status on a closed task reopens it. Only one root task may be started at a time, and a child starts only under a started parent; nothing is ever closed automatically. Closing never cascades: retire planned children before their parent, all in one call (children first).',
    task_read:
      'Read the task tree, the units that can be folded right now (each with an excerpt of its first message), recent fold, recall and nudge records, and context pressure.',
    compress:
      'Fold taskline units with summaries you write. units: [{ unitId, summary }] — unitId from task_read or a taskline nudge (closed tasks, gaps, partial turns). Open tasks cannot be folded. The folded span is replaced by your summary; use recall to pull originals back. A summary that is too short, or too thin for a unit of 5k tokens or more, is refused before the fold and comes back in `rejected` with the reason and the target length; the other units fold, so rewrite only the rejected ones. ',
    recall:
      'Return the original text of a folded unit as this call\'s result (nothing is replaced or restored). With unitId and query: only the passages that match (up to 8). With unitId alone: the whole unit, refused above recall.maxTokens — then pass a query. With query alone (offset optional): search every folded unit and answer with the unitIds and passages, 8 units per page ranked by the terms they match.',
    compressThin: '{id}: the summary is about {summary} tokens for a {tokens}-token unit, under {percent}%; write {target} tokens and keep the checklist from the spec (paths with line numbers, commands, errors and fixes, decisions with reasons, the user\'s corrections, what is left)',
  },
  tracking: `## Task tracking and context folding with taskline

Tasks are the unit of attribution: every message belongs to the task that was open when it was written, and folding respects that. task_tools are task_tree, task_tasks and task_read.

Create a task with task_tasks BEFORE the substantive work whenever a turn needs two or more tool calls, or the work spans more than one turn or one deliverable. Several deliverables in one request are several tasks, not one: plan them (see below) and start them one after another. One root task is STARTED at a time; subtasks go under it (parentTaskId). Update the task at checkpoints.

To plan ahead, create upcoming root tasks (or a task with its subtasks) with status "pending", several in one call: a planned task is created but not started, does not block other roots, and its span begins only when it starts. Start a planned task with task_tasks { id, status: "active" } when you actually begin it — only after the started root is closed, so tasks never overlap.

Plan on these occasions: (1) the user asks for several deliverables at once ("update the code, then reinstall", "paste all of A, B, C and D") — one planned root task per deliverable, started one after another, each with its own span, never all lumped into the task at hand; (2) the work has to stop and wait — a restart, the user's input, an upstream fix — the follow-up steps become planned tasks, the injection keeps listing them, start them when you resume; (3) the started root is blocked or paused: it still holds the only started slot, so when other work is to be done meanwhile, close it with the blocking reason in its note, plan the remaining steps, and reopen it when the dependency clears (a reopen starts a new segment); (4) a plan is dropped: retire it in the same call, children before parents — planned tasks never close on their own; (5) which to use: deliverables that follow each other are sibling planned root tasks, the breakdown of one deliverable is subtasks.

Close the task with task_tasks in the same turn its work is done — nothing closes tasks for you. A task the user paused is not to be advanced (no work on it, no new subtasks) until the user resumes it; a blocked task is waiting on a dependency — keep the blocking reason in its note and advance it only when the dependency clears or the user says to continue. Closing does not fold: finished tasks stay in full until the context is under pressure, so small tasks do not each cost a summary. Folding is pressure-driven. When a taskline nudge lists foldable units, answer it in that turn with one compress({ units: [{ unitId, summary }] }) call covering every unit you can summarize well; batching them into one call is the point. Write each summary to the summary spec below. Your summaries keep more than the engine's; units you leave unanswered are folded by the engine after the configured turns, with a worse summary.

`,
  // The self-heal rule for a rewound conversation; appended to the section text.
  ghostTask:
    'The injected state lists only tasks whose turns are still in the context. If it lists a started task you have no memory of (the conversation was rewound), retire it with task_tasks (status "retired") and start the work again.',
  trackingTail: `Use task_read to see the tree, the units that can be folded right now (each with an excerpt of its first message), and the fold, recall and nudge records. recall returns the original text of a folded unit as its result; it never restores or replaces anything.

When to recall: a summary lacks a detail you need to continue (an exact command, a path, an error text); the user asks about folded content; you are about to repeat an action done before and want to confirm how it went; a summary and the current state disagree.

How to search: recall({ unitId, query }) returns only the matching passages. Write the query as distinctive verbatim identifiers — a seq, a file:line, a hash, the error text. Terms are OR'ed, so more terms widen the search; passages matching more distinct terms rank first, then more hits, and the model's own words and tool-call arguments outrank tool output, so refine with a rarer term rather than adding more. At most 8 passages come back: search a few times rather than fetching a whole unit (which is also refused above recall.maxTokens). To find the unit first, recall({ query }) without unitId searches every folded unit and answers with the unitIds and passages, 8 per page in order of the terms they match (pass offset to page); it recalls nothing.

Tool calls are searched by their arguments and tool results by their output; the text the harness injects every step is not in the corpus. One reason the summary spec keeps identifiers verbatim is that they are the recall index.`,
  summarySpec: {
    long: `Summary spec (each summary is the only record of the folded span; write it for a reader months later who has only this text):
- First line: a title naming the unit. Then four sections, each as dense bullets:
  Request — what the user asked in this span; keep scope, constraints and acceptance criteria intact, quote short requests verbatim.
  Key facts — what was learned or done. Keep numbers with units, error codes, host and service names, config keys, paths, commands and signatures exactly as written, and say how each fact was confirmed (which command, file or probe). Must be there whenever the span has them: file paths with line numbers, commands and config values, errors and their fixes, how something was verified.
  Decisions — outcomes, decisions and their rationale ("chose X over Y because Z"); keep what was actually executed apart from what is only suggested. Must be there: every decision with its reason, and every correction, preference and constraint the user stated in this span.
  Open items — open objectives, open questions and TODOs this span leaves behind, or none. Must be there: what was explicitly requested and not finished, questions waiting for the user's call, the next step.
- Length follows the unit, and the target is given with each unit: for a unit of 5k tokens or more, at least 5% and about 5–15% of its size (a 20k-token unit deserves 1–3k tokens of summary); 50 characters is the floor of a small unit, never the target. A summary of a large unit under 3% is refused.
- Drop verbose logs, repeated reads, spent exploration and dead ends once their lesson is one line ("tried X, failed because Y").`,
    short:
      'Write each summary to the summary spec: a title line, then Request / Key facts / Decisions / Open items as dense bullets; keep numbers, error codes, host and service names, config keys and paths exactly, say how facts were confirmed, and keep executed work apart from suggestions; length about 5–15% of the unit, 50 characters is only the floor.',
  },
  state: {
    hiddenSummaries:
      'Folded units whose summaries are no longer in the context (the conversation was rewound or the summaries were removed); recall a unit when its content is needed:',
    changesHeading: 'Changes the user made from the sidebar since the last injection (act on them):',
    started: 'Started taskline tasks:',
    planned: 'Planned, not started:',
    plannedHint: 'Start a planned task with task_tasks { id, status: "active" } when you begin it, only after the started root is closed.',
    closing:
      'Close a task with task_tasks when its work is done; never leave finished work open. Nothing else closes tasks for you. Fold only when a taskline nudge lists units.',
    noTasksLegacy:
      'Taskline: this session has no task records yet; the conversation before this turn is unattributed history that can be folded (see task_read).',
    noTasks: 'Taskline: no tasks in this session yet.',
    legacyHint:
      'Before substantive multi-step work, create a task with task_tasks (one open root task at a time; subtasks go under it).',
    recent: 'Recently closed:',
    noOpenTask: 'Taskline: no open task. Before new multi-step work, create one with task_tasks.',
    noOpenTaskLegacy:
      'Taskline: this session has no task records yet; the conversation before this turn is unattributed history that can be folded (see task_read). Create a task with task_tasks before new multi-step work.',
    createHint: 'Before substantive multi-step work, create a task with task_tasks (one open root task at a time; subtasks go under it).',
  },
  change: {
    created: '+ {task} created',
    updated: '~ {task}: {parts}',
    status: 'status {from} → {to}',
    note: 'note: {text}',
    noteCleared: 'note: (cleared)',
    title: 'title → {text}',
    progress: 'progress {done}/{total}',
  },
  nudge: {
    header: 'Taskline nudge: context is at {percent}% ({used} / {window} tokens), past the soft threshold of {soft}%.',
    units: 'Foldable units (oldest first):',
    unit: '{id} 「{title}」 about {tokens} tokens, seq {from}–{to} — write {target} tokens',
    suggest:
      'Suggestion: call compress({ units: [{ unitId, summary }] }) once to fold the oldest units together. {spec}',
    autoFoldOn:
      'Units left unanswered for {turns} turns are folded by the engine (its summaries are worse than yours; fold them yourself).',
    autoFoldOff: 'The engine does not fold automatically: call compress yourself to handle these units.',
  },
  autoTurn:
    'The user changed tasks from the sidebar while you were idle. Respond to each change: a pause or block means stop working on that task and confirm; a note is an instruction to follow; done or retired means confirm the wrap-up; otherwise acknowledge briefly.',
}

const zh = {
  tools: {
    task_tree: '读取本会话的任务树。每个会话只有一棵树，它隐式存在，任务通过 task_tasks 添加。',
    task_tasks:
      '一次批量创建或编辑任务。不带 id 的 patch 创建任务（title 必填；parentTaskId 使其成为子任务）；status "pending" 表示规划（已创建、未开始）。带 id 的 patch 编辑它：title、description、note、details、done [已完成, 总数]、status。对规划任务设 status "active" 即开始（区间从此处算起）；done/retired 显式关闭；对已关闭任务设 open 状态即重开。同一时间只能开始一个根任务，子任务只能在已开始的父任务下开始；任何任务都不会被自动关闭。关闭不级联：退役带规划子任务的任务时，先子后父，同一批 patch 即可。',
    task_read:
      '读取任务树、当前可折叠的单元（各带首条消息的摘录）、近期的折叠 / 取回 / 提示记录，以及上下文压力。',
    compress:
      '用你自己写的摘要折叠 taskline 单元。units: [{ unitId, summary }] —— unitId 来自 task_read 或 taskline 提示（已关闭任务、间隙、部分轮次）。open 任务不可折。被折叠的区间会替换为你的摘要；需要原文时用 recall 取回。摘要过短，或对不少于 5k tokens 的单元过薄，会在折叠前被拒绝，随 `rejected` 带原因和目标篇幅返回；其余单元照折，只重写被拒绝的那几个。',
    recall:
      '把已折叠单元的原文作为本次调用的结果返回（不替换、不恢复任何内容）。带 unitId 和 query：只返回命中的段落（最多 8 段）。只带 unitId：整个单元，超过 recall.maxTokens 会拒绝——此时请带 query。只带 query（可选 offset）：搜索所有已折叠单元，按命中的词数排序，每页 8 个，返回命中的 unitId 和段落。',
    compressThin: '{id}：单元约 {tokens} tokens，摘要只有约 {summary} tokens，不到 {percent}%；请写 {target} tokens，并保留规格里的必写项（带行号的路径、命令、报错与修复、带理由的决策、用户的纠正、未完事项）',
  },
  trackingTail: `用 task_read 查看任务树、当前可折单元（各带首条消息的摘录）以及折叠 / 取回 / 提示记录。recall 把已折叠单元的原文段落作为工具结果返回，从不恢复或替换任何内容。

何时取回：摘要缺了继续工作需要的细节（精确的命令、路径、报错原文）；用户问到已折叠的内容；要重复一个之前做过的动作，先确认当时的结果；摘要和当前状态对不上。

怎么搜：recall({ unitId, query }) 只返回命中的段落。query 用有区分度的原样标识符——seq、文件:行、哈希、报错原文。多个词是「或」，越多越宽；命中的不同词数多的段在前、其次命中数，模型自己的话和工具调用参数排在工具输出之前，所以要细化就换更稀有的词，而不是加词。一次最多 8 段，宁可多搜几次，不要整单元取回（超过 recall.maxTokens 也会被拒绝）。不知道单元在哪时，recall({ query }) 不带 unitId 会搜所有已折叠单元，按命中的词数排序、每页 8 个（用 offset 翻页），返回命中的 unitId 和段落，不取回任何单元。

工具调用按参数搜、工具结果按输出搜；每步注入的状态文本不在语料里。摘要规格要求标识词原样保留，原因之一就是它是取回的索引。`,
  tracking: `## 用 taskline 跟踪任务与折叠上下文

任务是归属的单位：每条消息都属于写下它时处于进行中的任务，折叠也遵守这一点。任务工具是 task_tree、task_tasks 和 task_read。

只要一轮需要两次以上工具调用，或工作跨多轮 / 多个交付物，就在实质性工作之前用 task_tasks 建任务。一次请求里的多个交付物是多个任务，不是一个：按下面的规则规划，逐个启动。同一时间只有一个根任务处于「已开始」；子任务挂在它下面（parentTaskId）。在检查点更新任务。

要提前规划，可以一次创建多个 status "pending" 的根任务（或一个任务带多个子任务）：规划中的任务已创建、未开始，不阻塞其它根任务，它的区间从开始时才算。真正开工时用 task_tasks { id, status: "active" } 开始它——必须在当前已开始的根任务关闭之后，任务之间不重叠。

遇到这些情况就规划：（1）用户一次点了多个交付物（「更新代码，然后重装」「ABCD 都贴」）——每个交付物一个规划根任务，逐个启动，各有自己的归属区间，不要全塞进手头这一个任务；（2）工作要停下来等——重启、等用户输入、等上游修复——把后续步骤建成规划任务，注入会一直列着，恢复时再启动；（3）已开始的根任务受阻或被暂停：它仍占着唯一的已开始名额，期间有别的工作要做就关闭它、把阻塞原因留在备注，后续步骤建成规划任务，依赖解除后重开（重开会从重开点开新段）；（4）计划作废：在同一次调用里退役，先子后父——规划任务不会自动关闭；（5）怎么选：先后进行的交付物用同级规划根任务，同一个交付物的拆解用子任务。

任务做完的当轮就用 task_tasks 关闭——不会有别人替你关。用户暂停的任务不推进（不做它的工作、不建子任务），等用户继续；受阻的任务在等依赖——把阻塞原因写在 note 里，依赖解除或用户说继续再推进。关闭不等于折叠：上下文有压力之前，完成的任务保持原文，小任务不会各花一份摘要。折叠由压力驱动。收到 taskline 提示列出可折单元时，当轮用一次 compress({ units: [{ unitId, summary }] }) 把你能写好的单元尽量全折，合批是重点。摘要按下面的摘要规格写。你的摘要比引擎的好；多轮未处理的单元会被引擎折叠，摘要会更差。

`,
  ghostTask:
    '注入的状态只列上下文里仍然存在的轮次产生的任务。如果列出的已开始任务你在上下文里毫无印象（对话被回退过），用 task_tasks 把它终止（status "retired"）后重新开始。',
  summarySpec: {
    long: `摘要规格（每份摘要都是被折叠区间唯一的记录；写给几个月后只看这段文字、没有原文的读者）：
- 首行：命名该单元的标题。然后四段，每段都是密集要点：
  用户要求 —— 用户在这段里要求了什么；范围、约束和验收标准原样保留，简短的原话直接引用。
  关键事实 —— 学到或做了什么。数字带单位、报错码、主机与服务名、配置项、路径、命令和签名原样保留，并写明每条事实是怎么确认的（哪条命令、哪个文件、哪个探针）。这一段里有就必写：带行号的文件路径、命令与配置值、报错与修复、怎么验证的。
  结论与决策 —— 结果、决定及其理由（"选 X 而不是 Y，因为 Z"）；实际已执行的操作和只是建议的分开写。必写：每个决定和它的理由；用户在这一段里提出的纠正、偏好和约束。
  未完事项 —— 这段留下的开放目标、待解问题和 TODO，没有就写「无」。必写：明确要求了但没做完的、等用户拍板的问题、下一步。
- 篇幅与单元相称，目标篇幅随每个单元给出：不少于 5k tokens 的单元，不少于其 5%、约 5%–15%（2 万 tokens 的单元写 1–3k tokens）；小单元 50 字是下限，不是目标。大单元的摘要不到 3% 会被拒绝。
- 冗长日志、重复读取、已消耗的探索和死路，留下一句教训后就丢掉（"试了 X，因为 Y 失败"）。`,
    short:
      '摘要按摘要规格写：首行标题，然后 用户要求 / 关键事实 / 结论与决策 / 未完事项 四段密集要点；数字、报错码、主机与服务名、配置项、路径原样保留，写明怎么确认的，已执行与仅建议分开；篇幅约为单元的 5%–15%，50 字只是下限。',
  },
  state: {
    hiddenSummaries: '这些单元的摘要已不在上下文里（对话被回退过，或摘要被移除），需要原文时用 recall 取回：',
    changesHeading: '用户在侧边栏做的改动（自上次注入以来，照此执行）：',
    started: '进行中的任务：',
    planned: '已规划、未开始：',
    plannedHint: '真正开工时用 task_tasks { id, status: "active" } 开始，必须在当前已开始的根任务关闭之后。',
    closing: '任务做完就用 task_tasks 关闭，不要留着已完成的工作；别的都不会替你关。只在 taskline 提示列出单元时折叠。',
    noTasksLegacy: 'Taskline：本会话还没有任务记录；这一轮之前的对话是未归属的历史，可以折叠（见 task_read）。',
    noTasks: 'Taskline：本会话还没有任务。',
    legacyHint: '实质性多步工作开始前，用 task_tasks 建一个任务（同一时间一个 open 根任务，子任务挂在它下面）。',
    recent: '最近关闭：',
    noOpenTask: 'Taskline：当前没有 open 任务。新的多步工作开始前，用 task_tasks 建一个。',
    noOpenTaskLegacy: 'Taskline：本会话还没有任务记录；这一轮之前的对话是未归属的历史，可以折叠（见 task_read）。新的多步工作开始前，用 task_tasks 建一个任务。',
    createHint: '实质性多步工作开始前，用 task_tasks 建一个任务（同一时间一个 open 根任务，子任务挂在它下面）。',
  },
  change: {
    created: '+ {task} 新建',
    updated: '~ {task}：{parts}',
    status: '状态 {from} → {to}',
    note: '备注：{text}',
    noteCleared: '备注：（清除）',
    title: '标题 → {text}',
    progress: '进度 {done}/{total}',
  },
  nudge: {
    header: 'Taskline 压缩提示：上下文占用 {percent}%（{used} / {window} tokens），已到软阈值 {soft}%。',
    units: '可折叠的单元（从最旧到最新）：',
    unit: '{id} 「{title}」约 {tokens} tokens，seq {from}–{to}，摘要写 {target} tokens',
    suggest: '建议：调用 compress({ units: [{ unitId, summary }] }) 一次折叠最旧的几个单元。{spec}',
    autoFoldOn: '{turns} 轮内未处理的单元会由引擎自动折叠（引擎摘要不如你写的好，建议你自己压）。',
    autoFoldOff: '引擎不会自动折叠：请你自己调用 compress 处理这些单元。',
  },
  autoTurn:
    '用户在你空闲时从侧边栏改了任务。逐条响应：暂停或受阻意味着停止该任务并确认；备注是要照做的指令；完成或终止意味着确认收尾；其它情况简短确认即可。',
}

const dictionaries = { en, zh }

/** The host texts in the current language. */
export function texts(preference) {
  return dictionaries[currentLanguage(preference)]
}

/** `texts()` plus `fill` in one call site, for the places that only format. */
export function tTexts(preference) {
  const dictionary = texts(preference)
  return { ...dictionary, fill: (template, params) => fill(template, params) }
}
