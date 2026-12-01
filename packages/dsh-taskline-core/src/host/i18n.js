/**
 * Host-side texts, English and Chinese: tool descriptions, the tracking prompt,
 * the per-step state, the nudge, the summary spec and the automatic-turn message.
 * The host picks the language from `currentLanguage()`: the locale the client
 * synced over RPC, else the DSH locale setting when it is not `auto`, else en.
 */
const LOCALE_KEY = Symbol.for('dsh-taskline.locale')
const PREFERENCE_KEY = Symbol.for('dsh-taskline.localePreference')

/**
 * What a released summary turns into (review #106): a short instruction, not a
 * status note. The old wording ("已应用到压缩上下文") read as a format the model
 * then copied into new calls as its summary, so every batch came back refused
 * once per extra round. One canonical string, shared by the release projection
 * (engine) and the refusal text here.
 */
export const RELEASED_SUMMARY = '摘要已应用到检查点，正式调用请不要复制此消息。'
/** Markers an already-written log may still carry; isReleased keeps matching them. */
export const RELEASED_SUMMARY_LEGACY = ['摘要已应用到压缩上下文']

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
      'Create or edit tasks in one batch. A patch without id creates a task (title required; parentTaskId makes it a child); status "pending" plans it (created, not started). A patch with fromSeq/toSeq (and status done or retired) creates a task that claims an existing unattributed range — a task over past conversation; task_read lists the claimable runs and their turns. A patch with id edits it: title, description, note, details, done [completed, total], status. status "active" on a planned task starts it (its span begins there); done/retired closes the task explicitly; an open status on a closed task reopens it. One level runs one started task at a time (paused and blocked hold that slot too, so work you plan ahead is status "pending"); a child starts only under a started parent; nothing is ever closed automatically. Closing never cascades: retire planned children before their parent, all in one call (children first). A task is a unit whatever its size: it folds whole with one summary, and closing checks no size. splits still divides a task (or a run) by WORK — your boundaries, the engine only checks them: page through the step excerpts task_read returns and cut where one piece of work ends, 2 to 16 parts per call. Use it to give a long task sub-tasks of its own, or to close a big task with only its remainder left (split so the LAST part ends near where the work currently ends). Closing at a point is a different thing — a close patch that also carries toSeq ends the task there and leaves later conversation outside it. A parent is sized by what it owns: a sub-task range belongs to the sub-task and is folded there. When an open task has grown long, write its current state into its note first, then fold its head: the plan offers the head with its boundary, and compress may carry an endSeq on that unit to pick the boundary. shrink: [ids] stores its large tool results as placeholders (recall brings them back); it takes a task id or a gap-<seq> run, and the engine applies it by itself past the hard line.',
    task_read:
      'Read the task tree, the units that can be folded right now (each with an excerpt of its first message), recent fold, recall and nudge records, and context pressure. With unitId: that unit\'s turns and its full step list (seq, characters, characters so far, excerpt, and whether a split may end there), plus `boundaries` — the seqs a split may END a part at, and `splitEnd` — the seq the LAST part must end at (the task\'s own end; the fold unit may reach a few results past it, and those are not in boundaries); a unit with more steps than one page pages with offset and nextOffset. An open task\'s head is listed with its boundary: fold it when the task no longer needs the folded history, and write the task note first. splits still need every part to be a closed slice of history.',
    compress:
      'Fold taskline units with summaries you write. units: [{ unitId, summary }] — unitId from task_read or a taskline nudge (closed tasks, gaps, partial turns). An open task\'s head is foldable too: it carries its boundary, and may take an endSeq to pick it — write the task note first. Defer folding with { defer: one-line reason } when the current step still needs the content: the nudge counts as answered and re-fires when its conditions are met again. A tiny unit (a few sentences of gap, a couple of calls) need not get a full summary: { unitId, discard: true } folds it with NO summary, or { unitId, summary: one sentence, discard: true } keeps a one-line note — recall still returns the original. The folded span is replaced by your summary; use recall to pull originals back. The call is all or nothing: a unit that is refused (a summary under 50 characters or over 20000, a unit that is not foldable now) keeps the whole call from folding and comes back in `rejected` with the reason; rewrite and call again.One call folds a minimum of content in all: combine small units into it(the result says so when it is under).How long a summary should be follows what there is to record, never a share of the unit.Earlier compress calls in the history show their folded units without the summary — it exists once, as the checkpoint; write a new summary for every unit you fold.In a released call\'s arguments the summary field holds exactly the marker sentence "' + RELEASED_SUMMARY + '" — that is not a summary and never a format to copy into a new call. Compress units that lie next to each other in the same call: one replacement for a run costs one extra uncached tail, and skipping a unit between two you compress splits the fold into several replacements. A tool result the engine pruned in place is recalled as pruned-<seq>, the seq named in the marker inside it. A large tool result stored on arrival is replaced by a placeholder on the surface; its original comes back through recall as ccr-<seq>, the seq named in the placeholder. ',
    recall:
      'Return the original text of a folded unit as this call\'s result (nothing is replaced or restored). With unitId and query: only the passages that match (up to 8). With unitId alone: the whole unit, in pages of recall.maxTokens — pass the returned nextOffset as offset to continue. With query alone (offset optional): search every folded unit and every pruned tool result and answer with the unitIds and passages, 8 units per page ranked by the terms they match. A tool result the engine pruned is a unit too: pruned-<seq>.',
    compressOrder: '{id} stays for now: while a nudge is out, fold the units it recommends first ({units}) — a fold of an older unit re-bills everything behind it. Name all of the recommended ones in this call and the older ones may go with them.',
    compressReleased: 'the summary you sent is not a summary — it is the marker sentence a released call keeps in its place ("' + RELEASED_SUMMARY + '"). This unit is NOT folded yet: call compress again and write a new summary for it, as the summary spec describes; never copy the marker',
    compressNotFoldable: 'this unit is not foldable now (it is protected, already folded, or not a unit of the current plan); task_read lists the units that are',
    summariesInCheckpoint: 'the summaries you sent are written: they are the checkpoint above this call now. This call keeps only the unit ids — the summaries were released, not lost; no summary is missing.',
    compressSummaryLength: 'the summary is {length} characters: it runs from {min} to {max}',
    requireNudgeNone: 'compress needs a taskline nudge to answer: none has been shown in this session yet (requireNudge is on).',
    requireNudge: 'compress may only answer a nudge shown within the last {turns} model turns: wait for the next taskline nudge, or use /compact to fold on demand.',
    compressTooLittle: 'about {tokens} chars in all, under the minimum of {min} chars one call folds: add more units to the same call',
    prunedHint: '[taskline] the middle of this tool result (seq {seq}) was cut; recall({ unitId: "pruned-{seq}", query }) returns the matching passages of the original',
    retrieve: "Return the original text of a stored tool result as this call's result (nothing is replaced or restored). With unitId: the whole original, in pages — pass the returned nextOffset as offset to continue. With query: only the matching passages. The unitId is named in the placeholder that replaced the result on the surface.",
    retire: 'Take one folded unit\'s summary out of the context (its record and its original text stay; recall({ unitId }) still returns the original). The checkpoint is replaced by a one-line pointer.',
    rewrite: 'Replace one folded unit\'s summary with a new one you write (same spec as compress). The unit\'s heading is kept; the old summary stays in the log.',
    blockOpsOff: 'block operations are off (compress.blockOps): taskline_retire and taskline_rewrite are not available.',
    compressTail: '{count} foldable units remain (about {tokens} tokens): {ids} — fold more of them when the task no longer needs them.',
    ccrPlaceholder: '[taskline stored #ccr-{seq} · {tool} · {tokens} tok] "{title}"\n→ recall({ unitId: "ccr-{seq}", query }) returns the matching passages; taskline_retrieve({ unitId: "ccr-{seq}" }) pages the whole original.',
    absorbHint: '[taskline absorb] this tool result is about {tokens} tokens ({tool}); the task has consumed it — fold it now with compress({ units: [{ unitId: "tool-{seq}", summary }] }), writing the summary from what you extracted. Leave it only if the current step still needs the full text.',
  },
  recall: {
    prunedTitle: 'Pruned tool result',
    ccrTitle: 'Stored tool result',
  },
  tracking: `## Task tracking and context folding with taskline

Tasks are the unit of attribution: every message belongs to the task that was open when it was written, and folding respects that. The task tools are task_tree, task_tasks and task_read.

Create a task with task_tasks BEFORE the substantive work whenever a turn needs two or more tool calls, or the work spans more than one turn or one deliverable. Put that call in the same message as the first calls of the work (parallel tool calls): a task call in a message of its own costs one more request of the whole context, and so does a closing call — close the task together with another call whenever one is due. Several deliverables in one request are several tasks, not one: plan them (see below) and start them one after another. One root task is STARTED at a time; subtasks go under it (parentTaskId). Update the task at checkpoints.

To plan ahead, create upcoming root tasks (or a task with its subtasks) with status "pending", several in one call: a planned task is created but not started, does not block other roots, and its span begins only when it starts. Start a planned task with task_tasks { id, status: "active" } when you actually begin it — only after the started root is closed, so tasks never overlap.

Plan on these occasions: (1) the user asks for several deliverables at once ("update the code, then reinstall", "paste all of A, B, C and D") — one planned root task per deliverable, started one after another, each with its own span, never all lumped into the task at hand; (2) the work has to stop and wait — a restart, the user's input, an upstream fix — the follow-up steps become planned tasks, the injection keeps listing them, start them when you resume; (3) the started root is blocked or paused: it still holds the only started slot, so when other work is to be done meanwhile, close it with the blocking reason in its note, plan the remaining steps, and reopen it when the dependency clears (a reopen starts a new segment); (4) a plan is dropped: retire it in the same call, children before parents — planned tasks never close on their own; (5) which to use: deliverables that follow each other are sibling planned root tasks, the breakdown of one deliverable is subtasks.

Close the task with task_tasks in the same turn its work is done — nothing closes tasks for you — and write the close note in the same patch: what was done, what was decided, what is still open. The note is the task's permanent conclusion: it is read in the task list, injected on change, and used as the conclusions draft when you write the summary. If conversation about one piece of work sits unattributed, claim it as a task: with fromSeq AND toSeq (born closed), or with fromSeq alone to keep working in it — a live claim starts at once and takes the started slot, so its start must precede every started task. Seq coordinates live ONLY in tool returns — the messages themselves carry no numbers, and a seq is never guessed. To locate anything or pick a boundary, read task_read({ unitId }): the step list gives every message's seq, an excerpt, and canCut (whether a split may end there), and the answer's boundaries list holds the seqs you may copy directly into splits and claims; to claim or divide a run of unattributed conversation, read it first with task_read({ unitId: "gap-<seq>" }). A task the user paused is not to be advanced (no work on it, no new subtasks) until the user resumes it; a blocked task is waiting on a dependency — keep the blocking reason in its note and advance it only when the dependency clears or the user says to continue. Closing does not fold: finished tasks stay in full until the context is under pressure, so small tasks do not each cost a summary. Folding follows growth: once a step's worth of consumed content is foldable, a taskline nudge names the units it recommends — the most recently consumed ones, about one step. Fold them in your next step, together with that step's other calls (a step spent on compress alone costs one more request of the whole context), with one compress({ units: [{ unitId, summary }] }) call; leave the older units where they are unless you need them folded. You may fold less, or refuse, when the current step still needs the content. Write each summary to the summary spec below. Your summaries keep more than the engine's; units you leave unanswered are folded by the engine after the configured turns, with a worse summary.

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
  Decisions — outcomes, decisions and their rationale ("chose X over Y because Z"); keep what was actually executed apart from what is only suggested. Must be there: every decision with its reason, and every correction, preference and constraint the user stated in this span. When the span is (part of) a task, the close note is the draft for this section — expand it with what the content adds.
  Open items — open objectives, open questions and TODOs this span leaves behind, or none. Must be there: what was explicitly requested and not finished, questions waiting for the user's call, the next step.
- Length follows what there is to record, never a share of the unit: every line must earn its place, and a summary is long enough when the work can continue from it. A unit usually takes 150–800 tokens; a summary longer than its unit is copying it. When the unit holds nothing to record (consumed output, raw logs, repeated reads), one or two sentences saying what was read and whether anything came of it are enough — the four sections stay, empty ones say none. 50 characters is the floor, 20000 the ceiling.
- Drop verbose logs, repeated reads, spent exploration and dead ends once their lesson is one line ("tried X, failed because Y").`,
    short:
      'Write each summary to the summary spec: a title line, then Request / Key facts / Decisions / Open items as dense bullets; keep numbers, error codes, host and service names, config keys and paths exactly, say how facts were confirmed, and keep executed work apart from suggestions; length follows what there is to record, never a share of the unit: every line must earn its place; 50 characters is only the floor.',
    replayBoundary: {
      only: 'The span to summarize ends with the last message before this instruction and begins with the message that opens with: "{quote}". Everything before that message (earlier checkpoints, taskline rows, older turns) stays in the conversation as it is: do not summarize, merge or repeat it; read it only to keep names and facts consistent.',
      first: 'The span to summarize ends with the last message before this instruction and begins with the FIRST message that opens with: "{quote}" (later ones open the same way and are not where the span starts). Everything before that first message (earlier checkpoints, taskline rows, older turns) stays in the conversation as it is: do not summarize, merge or repeat it; read it only to keep names and facts consistent.',
      last: 'The span to summarize ends with the last message before this instruction and begins with the LAST message that opens with: "{quote}" (earlier ones open the same way and are not where the span starts). Everything before that last message (earlier checkpoints, taskline rows, older turns) stays in the conversation as it is: do not summarize, merge or repeat it; read it only to keep names and facts consistent.',
    },
  },
  state: {
    hiddenSummaries:
      'Folded units whose summaries are no longer in the context (the conversation was rewound or the summaries were removed); recall a unit when its content is needed:',
    requests: 'Control requests from the user, to handle at your next safe checkpoint (they stop being listed once the task\x27s status moved):',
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
    header: 'Taskline nudge: this is an efficiency hint to compress early and keep context lean — not an overflow warning. A separate, stronger alert appears if the context is actually full. Fold what the task no longer needs — by need, not by a percentage.',
    emergencyHeader: '⚠️ Context limit reached — compress now. Prioritize consumed tool outputs.',
    philosophy: 'Compression philosophy: compress by need, not by percentage — fold what the current step no longer needs. Compress consumed outputs, not work in progress: the summary you write becomes the only record of the replaced span, so keep file paths with line numbers, commands, config values, errors, decisions with their reasons, and open objectives; drop verbose logs, repeated reads and dead ends once their lesson is one line.',
    breakdown: 'Context breakdown',
    tierTrigger: '[TIER {tier} {name} TRIGGER]',
    distillName: 'DISTILLATION',
    condenseName: 'CONDENSATION',
    targets: 'Target blocks ({count}) — each folds into the new summary:',
    tierExample: 'Example: compress({ units: [{ unitId: "{id}", summary: "merged summary of the covered summaries" }] })',
    oneCall: 'If you compress, fold the units you keep in ONE call — one compress({ units: [{ unitId, summary }] }) carrying every unit; skipping a unit between two you compress splits the fold into several replacements. Units the task still needs can wait: they reappear in later nudges.',
    units: 'Units that fold most cheaply — the most recently consumed ones (newest first):',
    unit: '{id} 「{title}」 about {tokens} tokens, seq {from}–{to}',
    unitSegment: '(segment {index}/{count} of the same task; the previous one stops at {reason})',
    unitHead: '(open task: folds its history up to this boundary — write the task note first)',
    groupMember: 'checkpoint seq {seq}: {title}',
    headsNote: 'An open task\'s head is in the list: BEFORE folding it, write what is done, decided and still open into the task note (task_tasks { id, note }) — the note stays with the task, the detail goes into the summary.',
    segmentReason: { checkpoint: 'a checkpoint', regenerated: 'a row the harness re-inserts', protected: 'protected content' },
    rest: '{count} more foldable units, about {tokens} tokens in all, older than these (task_read lists them); fold them too when the task no longer needs them.',
      suggest:
      'Call compress({ units: [{ unitId, summary }] }) in your next step, together with the rest of that step\'s calls — a step spent on compress alone costs one more request of the whole context. Which units to fold is your call: fold what the current step no longer needs, leave what it does. Compress neighbouring units in the same call: a unit you skip between two you compress splits the fold into several replacements. {spec}',
      autoFoldOn:
        'Units left unanswered for {turns} turns are folded by the engine (its summaries are worse than yours; compress them yourself).',
      fillsGaps: 'A unit you skip between two you compress is folded with them by the engine, and the result lists it under engineFolded.',
      autoFoldOff: 'Below the hard threshold of {hard}% the engine does not fold by itself: call compress yourself to handle these units. Past it the engine folds whatever it takes.',
  },
  // The sidebar's pause and continue, the way Timeline's work controls read.
  control: {
    title: 'Taskline · task controls',
    task: 'Task: {title} ({id}) · {status}',
    pause: 'At a safe checkpoint, pause this task with task_tasks (status paused) and record why in its note. Keep the progress already saved. If the user asked for other work, go on with it; otherwise end the turn.',
    resume: 'Continue this task, preserving its progress: set it active with task_tasks (check what blocks it first), then work on it.',
    start: 'Start this planned task: set it active with task_tasks (another started root task has to be closed first), then work on it.',
    done: 'Mark this task done with task_tasks (status done) and note what was delivered. Keep the progress already saved. If the user asked for other work, go on with it; otherwise end the turn.',
    blocked: 'Set this task to blocked with task_tasks and record in its note what blocks it.',
    retire: 'Retire this task with task_tasks (status retired) and record why in its note. Keep the progress already saved. If the user asked for other work, go on with it; otherwise end the turn.',
    reopen: 'Reopen this task: set it active with task_tasks (another started root task has to be closed first) and continue where it stopped.',
    reply: 'Record the status change in the task; the user sees it in the sidebar.',
    names: { pause: 'pause', resume: 'continue', start: 'start', done: 'mark done', blocked: 'block', retire: 'retire', reopen: 'reopen' },
  },
  autoTurn:
    'The user changed tasks from the sidebar while you were idle. Respond to each change: a pause or block means stop working on that task and confirm; a note is an instruction to follow; done or retired means confirm the wrap-up; otherwise acknowledge briefly.',
}

const zh = {
  tools: {
    task_tree: '读取本会话的任务树。每个会话只有一棵树，它隐式存在，任务通过 task_tasks 添加。',
    task_tasks:
      '一次批量创建或编辑任务。不带 id 的 patch 创建任务（title 必填；parentTaskId 使其成为子任务）；status "pending" 表示规划（已创建、未开始）。带 id 的 patch 编辑它：title、description、note、details、done [已完成, 总数]、status。对规划任务设 status "active" 即开始（区间从此处算起）；done/retired 显式关闭；对已关闭任务设 open 状态即重开。同一层级同一时间只能开始一个任务（暂停、受阻也占着这个名额，要提前规划就用 status "pending"）；子任务只能在已开始的父任务下开始；任何任务都不会被自动关闭。关闭不级联：退役带规划子任务的任务时，先子后父，同一批 patch 即可。带 fromSeq/toSeq 的 patch（status 为 done 或 retired）为一段已有的未归属对话新建任务（认领）；task_read 列出可认领的区间与各轮。任务是折叠单元，多大都整折：一份摘要记全它，关闭也不检查大小。splits 仍然按工作来拆任务（或区间）——边界由你指定、引擎只校验：翻页读 task_read 的步骤摘录，在一件事结束的地方切，一次 2 到 16 段。用它给长任务划出子任务，或让大任务只剩尾巴后关闭（让最后一段终点落到“工作目前的末尾”附近）。按定点关闭是另一件事——关闭的 patch 同时带 toSeq 时，任务就在那里结束，之后的对话落在它之外。父任务按自己拥有的内容计尺寸：子任务区间属于子任务，也在子任务那边折叠。开放任务涨得太长时，先把当前状态写进备注，再折它的头部：提示会给出头部单元和它的边界，compress 可以在该单元上带 endSeq 自选边界。shrink: [ids] 把它的大工具结果入库成占位符（原文用 recall 取回）；接受任务 id 或 gap-<seq> 区间，硬阈值之后引擎也会自己执行。',
    task_read:
      '读取任务树、当前可折叠的单元（各带首条消息的摘录）、近期的折叠 / 取回 / 提示记录，以及上下文压力。带 unitId：该单元的轮清单与完整步骤清单（序号、本步字符数、至今累计字符数、摘录、该处能否作为切点），以及 `boundaries`——拆分时可以作为一个部分终点的 seq，`splitEnd`——最后一部分必须结束的序号（任务自己的终点；单元终点可能比它多几条收尾的结果，那几条不在 boundaries 里）；步骤超过一页时用 offset 翻页（返回 nextOffset）。开放任务的头部会连同它的边界一起列出：任务不再需要已折叠的历史时就折它，折之前先写任务备注。拆分仍然要求每段都是一段已关闭的历史切片。',
    compress:
      '用你自己写的摘要折叠 taskline 单元。units: [{ unitId, summary }] —— unitId 来自 task_read 或 taskline 提示（已关闭任务、间隙、部分轮次）。开放任务的头部也可折叠：单元自带边界，可用 endSeq 自选边界——折之前先写任务备注。小单元（几句话的间隙、几个调用的小任务）不值得写完整摘要时，用 { unitId, discard: true } 不写摘要直接丢弃，或 { unitId, summary: 一句话, discard: true } 留一句备忘——原文仍可用 recall 取回。当前步骤还需要这些内容时，可用 { defer: 一句原因 } 推迟折叠：提示记为已处理，条件再次满足时会重新提醒。被折叠的区间会替换为你的摘要；需要原文时用 recall 取回。整批要么全折、要么不折：有单元被拒（摘要不足 50 字或超过 20000 字、单元当前不可折）时这次调用什么都不折，被拒的单元和原因随 `rejected` 返回，改好后重新调用。一次调用至少要折够一个最小量：小单元合并进同一次调用（不够时返回里会说明）。摘要该写多长跟着要记的内容走，不算单元的比例。历史里更早的 compress 调用，已折叠的单元不再带摘要——它只以检查点的形式存在一份；你折的每个单元都写新的摘要。历史调用参数里的 summary 位置只会是标记句「' + RELEASED_SUMMARY + '」——它不是摘要，也绝不是可以照抄进新调用的格式。相邻的单元尽量在同一次调用中一起压缩：跳过中间某个单元会把一次折叠拆成多次替换。引擎原地裁剪过的工具结果用 pruned-<seq> 取回，seq 写在结果里的裁剪标记处。到货即入库的大工具结果在表面上是占位符，原文用 ccr-<seq> 取回，seq 写在占位符里。',
    recall:
      '把已折叠单元的原文作为本次调用的结果返回（不替换、不恢复任何内容）。带 unitId 和 query：只返回命中的段落（最多 8 段）。只带 unitId：整个单元，按 recall.maxTokens 分页——把返回里的 nextOffset 作为 offset 传回即可续读。只带 query（可选 offset）：搜索所有已折叠单元和被裁剪的工具结果，按命中的词数排序，每页 8 个，返回命中的 unitId 和段落。引擎裁剪过的工具结果也是一个单元：pruned-<seq>。',
    compressOrder: '{id} 先留着：提示挂着时先折它推荐的单元（{units}）——折更旧的单元会把它背后的内容全部重新计费。同一次调用里把推荐的单元全部压缩，更旧的可以一起折。',
    compressReleased: '你交的不是摘要——那是折叠成功后留在调用参数里的标记原话「' + RELEASED_SUMMARY + '」。这个单元还没有折：现在重新调用 compress，按摘要规格为它写一份新的摘要，不要复制这句标记',
    compressNotFoldable: '这个单元现在不可折（受保护、已折叠，或不在当前计划里）；task_read 会列出当前可折的单元',
    summariesInCheckpoint: '你发的 {count} 份摘要已经写入：它们就是这次调用之后的检查点。调用参数里现在只剩单元编号——摘要被释放了，不是丢了，没有遗漏任何摘要。',
    compressTooLittle: '合计约 {tokens} 字，不到一次折叠至少要折的 {min} 字：把更多单元放进同一次调用',
    compressSummaryLength: '摘要是 {length} 字：要在 {min} 到 {max} 字之间',
    requireNudgeNone: 'compress 需要一条 taskline 提示来回应：本会话还没有提示（requireNudge 已开启）。',
    requireNudge: 'compress 只能回应最近 {turns} 个模型轮内出现过的提示：等下一条 taskline 提示，或用 /compact 手动折叠。',
    prunedHint: '[taskline] 这个工具结果（seq {seq}）的中段已被裁剪；用 recall({ unitId: "pruned-{seq}", query }) 取回原文里命中的段落',
    retrieve: '把已入库的工具结果原文作为本次调用的结果返回（不替换、不恢复任何内容）。带 unitId：整个原文，按页返回——把返回里的 nextOffset 作为 offset 传回即可续读。带 query：只返回命中的段落。unitId 写在替换原文的占位符里。',
    retire: '把一个已折叠单元的摘要从上下文撤下（折叠记录与原文都在；recall({ unitId }) 仍返回原文）。检查点被替换为一行指针。',
    rewrite: '把你写的一份新摘要替换某个已折叠单元的现有摘要（规格同 compress）。单元的标题行保留；旧摘要留在日志里。',
    blockOpsOff: '块生命周期操作未开启（compress.blockOps）：taskline_retire 与 taskline_rewrite 不可用。',
    compressTail: '还有 {count} 个可折单元（约 {tokens} tokens）：{ids}——任务不再需要时可以继续折。',
    ccrPlaceholder: '[taskline 已入库 #ccr-{seq} · {tool} · {tokens} tok]「{title}」\n→ recall({ unitId: "ccr-{seq}", query }) 返回命中段落；taskline_retrieve({ unitId: "ccr-{seq}" }) 分页取回原文。',
    absorbHint: '[taskline absorb] 这个工具结果约 {tokens} tokens（{tool}）；任务已经消费完——现在就用 compress({ units: [{ unitId: "tool-{seq}", summary }] }) 把它折叠，摘要写你从结果里提取的要点。当前步骤还要用全文时才保留。',
  },
  recall: {
    prunedTitle: '已裁剪的工具结果',
    ccrTitle: '已入库的工具结果',
  },
  trackingTail: `用 task_read 查看任务树、当前可折叠单元（各带首条消息的摘录）以及折叠 / 取回 / 提示记录。recall 把已折叠单元的原文段落作为工具结果返回，从不恢复或替换任何内容。

何时取回：摘要缺了继续工作需要的细节（精确的命令、路径、报错原文）；用户问到已折叠的内容；要重复一个之前做过的动作，先确认当时的结果；摘要和当前状态对不上。

怎么搜：recall({ unitId, query }) 只返回命中的段落。query 用有区分度的原样标识符——seq、文件:行、哈希、报错原文。多个词是「或」，越多越宽；命中的不同词数多的段在前、其次命中数，模型自己的话和工具调用参数排在工具输出之前，所以要细化就换更稀有的词，而不是加词。一次最多 8 段，宁可多搜几次，不要整单元取回（超过 recall.maxTokens 也会被拒绝）。不知道单元在哪时，recall({ query }) 不带 unitId 会搜所有已折叠单元，按命中的词数排序、每页 8 个（用 offset 翻页），返回命中的 unitId 和段落，不取回任何单元。

工具调用按参数搜、工具结果按输出搜；每步注入的状态文本不在语料里。摘要规格要求标识词原样保留，原因之一就是它是取回的索引。`,
  tracking: `## 用 taskline 跟踪任务与折叠上下文

任务是归属的单位：每条消息都属于写下它时处于进行中的任务，折叠也遵守这一点。任务工具是 task_tree、task_tasks 和 task_read。

只要一轮需要两次以上工具调用，或工作跨多轮 / 多个交付物，就在实质性工作之前用 task_tasks 建任务，并把这个调用和这一轮最先的几个工具调用放在同一条消息里（并行调用）——单独为建任务发一条消息，会多付一次整段上下文的费用；关闭任务同理，能和别的调用同一条消息就放一起。一次请求里的多个交付物是多个任务，不是一个：按下面的规则规划，逐个启动。同一时间只有一个根任务处于「已开始」；子任务挂在它下面（parentTaskId）。在检查点更新任务。

要提前规划，可以一次创建多个 status "pending" 的根任务（或一个任务带多个子任务）：规划中的任务已创建、未开始，不阻塞其它根任务，它的区间从开始时才算。真正开工时用 task_tasks { id, status: "active" } 开始它——必须在当前已开始的根任务关闭之后，任务之间不重叠。

遇到这些情况就规划：（1）用户一次点了多个交付物（「更新代码，然后重装」「ABCD 都贴」）——每个交付物一个规划根任务，逐个启动，各有自己的归属区间，不要全塞进手头这一个任务；（2）工作要停下来等——重启、等用户输入、等上游修复——把后续步骤建成规划任务，注入会一直列着，恢复时再启动；（3）已开始的根任务受阻或被暂停：它仍占着唯一的已开始名额，期间有别的工作要做就关闭它、把阻塞原因留在备注，后续步骤建成规划任务，依赖解除后重开（重开会从重开点开新段）；（4）计划作废：在同一次调用里退役，先子后父——规划任务不会自动关闭；（5）怎么选：先后进行的交付物用同级规划根任务，同一个交付物的拆解用子任务。

任务做完的当轮就用 task_tasks 关闭——不会有别人替你关——并在同一个 patch 里写关闭备注：做了什么、定了什么、还剩什么。备注是任务的永久结论：任务列表里直接可读，变化时注入，也是你写摘要时「结论与决策」一段的底稿。对话里有一段没归属但明显属于某项工作的内容时，把它认领成任务：带 fromSeq 和 toSeq（出生即关闭），或只带 fromSeq 继续在里面工作——认领为进行中会立刻占住唯一开始名额，所以它的起点必须早于所有已开始任务。序号坐标只存在于工具返回里——消息文本本身没有编号，也不许猜：要定位内容或选边界，读 task_read({ unitId })，步骤清单给出每条消息的 seq、摘录和 canCut（该处能否作为切点），返回顶部的 boundaries 列表列出可直接复制的合法终点；认领或拆分段落之前，先用 task_read({ unitId: "gap-<seq>" }) 把它读一遍。用户暂停的任务不推进（不做它的工作、不建子任务），等用户继续；受阻的任务在等依赖——把阻塞原因写在 note 里，依赖解除或用户说继续再推进。关闭不等于折叠：完成的任务保持原文，直到可折叠的已消费内容攒够一步，小任务不会各花一份摘要。折叠跟着增量走：攒够一步时，taskline 提示会列出它建议的单元——最近消费的那几个，约一步的量。在你的下一步里把它们和那一步的其它调用放在一起折（单独为 compress 停一步，会多付一次整段上下文），用一次 compress({ units: [{ unitId, summary }] })；更旧的单元留在原处，除非你需要它们被折叠。当前步骤还要用这些内容时，可以少折或拒绝。摘要按下面的摘要规格写。你的摘要比引擎的好；多轮未处理的单元会被引擎折叠，摘要会更差。

`,
  ghostTask:
    '注入的状态只列上下文里仍然存在的轮次产生的任务。如果列出的已开始任务你在上下文里毫无印象（对话被回退过），用 task_tasks 把它终止（status "retired"）后重新开始。',
  summarySpec: {
    long: `摘要规格（每份摘要都是被折叠区间唯一的记录；写给几个月后只看这段文字、没有原文的读者）：
- 首行：命名该单元的标题。然后四段，每段都是密集要点：
  用户要求 —— 用户在这段里要求了什么；范围、约束和验收标准原样保留，简短的原话直接引用。
  关键事实 —— 学到或做了什么。数字带单位、报错码、主机与服务名、配置项、路径、命令和签名原样保留，并写明每条事实是怎么确认的（哪条命令、哪个文件、哪个探针）。这一段里有就必写：带行号的文件路径、命令与配置值、报错与修复、怎么验证的。
  结论与决策 —— 结果、决定及其理由（"选 X 而不是 Y，因为 Z"）；实际已执行的操作和只是建议的分开写。必写：每个决定和它的理由；用户在这一段里提出的纠正、偏好和约束。该单元属于（或部分属于）某个任务时，关闭备注就是这一段的底稿——用正文内容把它展开。
  未完事项 —— 这段留下的开放目标、待解问题和 TODO，没有就写「无」。必写：明确要求了但没做完的、等用户拍板的问题、下一步。
- 篇幅跟着要记的内容走，不算单元的比例：每一行都要有存在的理由，读到摘要能接着做事就够。一个单元通常 150–800 tokens；比单元原文还长的摘要就是在抄原文。单元里没有要记的内容时（已消费的输出、原始日志、重复读取），一两句写清读了什么、有没有结论即可——四段照常，没有的段写「无」。50 字是下限，20000 字是上限。
- 冗长日志、重复读取、已消耗的探索和死路，留下一句教训后就丢掉（"试了 X，因为 Y 失败"）。`,
    short:
      '摘要按摘要规格写：首行标题，然后 用户要求 / 关键事实 / 结论与决策 / 未完事项 四段密集要点；数字、报错码、主机与服务名、配置项、路径原样保留，写明怎么确认的，已执行与仅建议分开；篇幅跟着要记的内容走，不算单元的比例：每一行都要有存在的理由；50 字只是下限。',
    replayBoundary: {
      only: '要总结的区间到这条指令之前的最后一条消息为止，从以「{quote}」开头的那条消息开始。这条消息之前的内容（更早的检查点、taskline 行、更早的轮次）原样留在对话里：不要总结、合并或复述它，只用来保持名称和事实一致。',
      first: '要总结的区间到这条指令之前的最后一条消息为止，从以「{quote}」开头的第一条消息开始（后面还有以同样文字开头的消息，不是起点）。这条消息之前的内容（更早的检查点、taskline 行、更早的轮次）原样留在对话里：不要总结、合并或复述它，只用来保持名称和事实一致。',
      last: '要总结的区间到这条指令之前的最后一条消息为止，从以「{quote}」开头的最后一条消息开始（前面还有以同样文字开头的消息，不是起点）。这条消息之前的内容（更早的检查点、taskline 行、更早的轮次）原样留在对话里：不要总结、合并或复述它，只用来保持名称和事实一致。',
    },
  },
  state: {
    hiddenSummaries: '这些单元的摘要已不在上下文里（对话被回退过，或摘要被移除），需要原文时用 recall 取回：',
    requests: '用户的任务控制请求，请在下一个安全节点处理（任务状态变了之后就不再列出）：',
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
    header: 'Taskline 压缩提示：这是保持上下文精简的效率提醒，不是溢出警告；上下文真的满了会出现更强的警报。把任务已经不再需要的内容折掉——按需要折，不按百分比。',
    emergencyHeader: '⚠️ 上下文已到上限——现在就压缩。优先折已经用完的工具输出。',
    philosophy: '压缩哲学：按需要折，不按百分比——当前步骤不再需要的才折。折的是已消费的输出，不是正在进行的工作：你写的摘要是被替换区间唯一的记录，保留带行号的文件路径、命令、配置值、报错、决定及其理由、未完成的目标；冗长日志、重复读取、死路留下一句教训后即可丢弃。',
    breakdown: '上下文构成',
    tierTrigger: '[第 {tier} 层{name}触发]',
    distillName: '蒸馏',
    condenseName: '浓缩',
    targets: '目标块（{count}）——各自并入新摘要：',
    tierExample: '示例：compress({ units: [{ unitId: "{id}", summary: "被覆盖摘要的合并摘要" }] })',
    oneCall: '要折就把保留的单元放进同一次调用——一次 compress({ units: [{ unitId, summary }] }) 带上所有单元；跳过中间某个单元会把一次折叠拆成多次替换。任务还要用的单元可以等：后面的提示会再列出。',
    units: '折起来最省的单元——最近消费的那几个（从新到旧）：',
    unit: '{id} 「{title}」约 {tokens} tokens，seq {from}–{to}',
    unitSegment: '（同一任务的第 {index}/{count} 段，上一段止于{reason}）',
    unitHead: '（开放任务：折叠到本边界为止的历史——先写任务备注）',
    groupMember: '检查点 seq {seq}：{title}',
    headsNote: '清单里有开放任务的头部：折它之前，先把已做、已定、未完写进任务备注（task_tasks { id, note }）——备注留在任务上，细节进摘要。',
    segmentReason: { checkpoint: '检查点', regenerated: '宿主重新注入的行', protected: '受保护内容' },
    rest: '更旧的还有 {count} 个可折单元，合计约 {tokens} tokens（task_read 里逐个列出）；任务不再需要时也可以一起折。',
    suggest: '在你的下一步里调用 compress({ units: [{ unitId, summary }] })，和那一步的其它调用放在一起——单独为 compress 停一步，会多付一次整段上下文。折哪些由你判断：当前步骤不再需要的折掉，还要用的留着。相邻的单元尽量在同一次调用中一起压缩：跳过中间某个单元会把一次折叠拆成多次替换。{spec}',
    autoFoldOn: '{turns} 轮内未处理的单元会由引擎自动折叠（引擎摘要不如你写的好，建议由模型自行压缩）。',
    fillsGaps: '压缩时跳过的中间单元由引擎一并折叠，返回里列在 engineFolded。',
    autoFoldOff: '硬阈值（{hard}%）以下引擎不会自动折叠：请你自己调用 compress 处理这些单元；到了硬阈值，引擎会不惜代价折叠。',
  },
  // 侧边栏的暂停与继续，措辞对齐 Timeline 的工作控制。
  control: {
    title: 'Taskline · 任务控制',
    task: '任务：{title}（{id}）· {status}',
    pause: '请在安全节点用 task_tasks 把这个任务设为 paused，并在备注里写明原因；保留已保存的进度。如果用户还要求了其它工作，请继续处理，否则结束本轮。',
    resume: '继续这个任务，保留进度：用 task_tasks 把它设为 active（先确认没有阻塞），然后接着做。',
    start: '开始这个规划中的任务：用 task_tasks 把它设为 active（若还有别的已开始的根任务，先关闭它），然后开始做。',
    done: '用 task_tasks 把这个任务标记为 done，并在备注里写一句交付了什么；保留已保存的进度。如果用户还要求了其它工作，请继续处理，否则结束本轮。',
    blocked: '用 task_tasks 把这个任务设为 blocked，并在备注里写明被什么阻塞。',
    retire: '用 task_tasks 把这个任务设为 retired（终止），并在备注里写明原因；保留已保存的进度。如果用户还要求了其它工作，请继续处理，否则结束本轮。',
    reopen: '重开这个任务：用 task_tasks 把它设为 active（若还有别的已开始的根任务，先关闭它），从中断处接着做。',
    reply: '状态变化记在任务上，用户在侧边栏能看到。',
    names: { pause: '暂停', resume: '继续', start: '开始', done: '完成', blocked: '受阻', retire: '终止', reopen: '重开' },
  },
  autoTurn:
    '用户在你空闲时从侧边栏改了任务。逐条响应：暂停或受阻意味着停止该任务并确认；备注是要照做的指令；完成或终止意味着确认收尾；其它情况简短确认即可。',
}

export const dictionaries = { en, zh }

/** The host texts in the current language. */
export function texts(preference) {
  return dictionaries[currentLanguage(preference)]
}

/** `texts()` plus `fill` in one call site, for the places that only format. */
export function tTexts(preference) {
  const dictionary = texts(preference)
  return { ...dictionary, fill: (template, params) => fill(template, params) }
}
