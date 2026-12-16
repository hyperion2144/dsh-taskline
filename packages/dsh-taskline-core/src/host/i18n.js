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
    task_read:
      'Read folding units. WITHOUT unitId it lists every foldable unit of the current plan (id, title, kind, tokens) — the authoritative list when a stale prompt is silent. WITH `unitId` — a unit from the compress prompt or that list ("t-3", "gap-42"), a task id, or the id with a seq tail ("t-3#120") — it answers that unit\'s turns and its full step list (seq, characters, characters so far, excerpt, and whether a cut may end there), plus `boundaries` — the seqs a cut may END a part at — and `splitEnd`, the seq the last part must end at. A unit with more steps than one page pages with offset and nextOffset. It is also how a gap\'s content is read.',
    compress:
      'Fold taskline units with summaries you write. units: [{ unitId, summary }] — unitId from task_read or a taskline nudge (closed tasks, gaps, partial turns). An open task\'s head is foldable too: it carries its boundary, and may take an endSeq to pick it — write the task note first. Defer folding with { defer: one-line reason } when the current step still needs the content: the nudge counts as answered and re-fires when its conditions are met again. A tiny unit (a few sentences of gap, a couple of calls) need not get a full summary: { unitId, discard: true } folds it with NO summary, or { unitId, summary: one sentence, discard: true } keeps a one-line note — recall still returns the original. The folded span is replaced by your summary; use recall to pull originals back. The call is all or nothing: a unit that is refused (a summary under 50 characters or over 20000, a unit that is not foldable now) keeps the whole call from folding and comes back in `rejected` with the reason; rewrite and call again.One call folds a minimum of content in all: combine small units into it(the result says so when it is under).How long a summary should be follows what there is to record, never a share of the unit.Earlier compress calls in the history show their folded units without the summary — it exists once, as the checkpoint; write a new summary for every unit you fold.In a released call\'s arguments the summary field holds exactly the marker sentence "' + RELEASED_SUMMARY + '" — that is not a summary and never a format to copy into a new call. Compress units that lie next to each other in the same call: one replacement for a run costs one extra uncached tail, and skipping a unit between two you compress splits the fold into several replacements. A tool result the engine pruned in place is recalled as pruned-<seq>, the seq named in the marker inside it. A large tool result stored on arrival is replaced by a placeholder on the surface; its original comes back through recall as ccr-<seq>, the seq named in the placeholder. ',
    recall:
      'Return the original text of a folded unit as this call\'s result (nothing is replaced or restored). With unitId and query: only the passages that match (up to 8). With unitId alone: the whole unit, in pages of recall.maxTokens — pass the returned nextOffset as offset to continue. With query alone (offset optional): search every folded unit and every pruned tool result and answer with the unitIds and passages, 8 units per page ranked by the terms they match. A tool result the engine pruned is a unit too: pruned-<seq>.',
    compressOrder: '{id} stays for now: while a nudge is out, fold the units it recommends first ({units}) — a fold of an older unit re-bills everything behind it. Name all of the recommended ones in this call and the older ones may go with them.',
    compressReleased: 'the summary you sent is not a summary — it is the marker sentence a released call keeps in its place ("' + RELEASED_SUMMARY + '"). This unit is NOT folded yet: call compress again and write a new summary for it, as the summary spec describes; never copy the marker',
    compressNotFoldable: 'this unit is not foldable now (it is protected, already folded, or not a unit of the current plan); task_read without unitId lists the units that are',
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
  tracking: `## Context folding with taskline

Tasks are the unit of attribution: every message belongs to the task that was open when it was written, and folding respects that.

Folding follows growth: once a step's worth of consumed content is foldable, a taskline nudge names the units it recommends — the most recently consumed ones, about one step. Fold them in your next step, together with that step's other calls (a step spent on compress alone costs one more request of the whole context), with one compress({ units: [{ unitId, summary }] }) call; leave the older units where they are unless you need them folded. You may fold less, or refuse, when the current step still needs the content. Write each summary to the summary spec below. Your summaries keep more than the engine's; units you leave unanswered are folded by the engine after the configured turns, with a worse summary.
`,
  timelineDiscipline: `## Task discipline with Timeline

Decide whether the work deserves a task tree BEFORE you start: work that needs several steps, several deliverables, or will span more than one reply gets a task tree first (timeline_tasks) so every step lands inside a task's window; a single short answer that needs no multi-step work gets none. Do not wait for the user to ask for one.

The task list itself lives in the Timeline plugin (timeline_tree, timeline_tasks, timeline_pull); taskline derives attribution, folding and recall from it. Timeline's own guidance covers building and structuring the plan; this section carries the order Timeline does not enforce, and the taskline guard rejects a call that breaks it. One active task at a time — it is the unit the fold names — and separate start and finish updates:

- Start work on a task by setting it active with timeline_tasks. Keep exactly ONE task active at a time.
- Before switching to another task, set the current one paused; resume it the same way when you come back.
- Set a finished task done in the same turn its work ends — nothing marks tasks done for you — and write the note in the same call: what was done, what was decided, what is still open. The note is the task's permanent conclusion: it is read in the task list, injected on change, and used as the conclusions draft when you write the summary.
- One call changes one task's state. Never batch several tasks to done in one call — such a batch is exactly what folding cannot untangle.
- Retirement needs no prior start: dropping a plan retires its tasks (subtree: true takes a whole branch), children before parents.
`,
  // The self-heal rule for a rewound conversation; appended to the section text.
  ghostTask:
    'The injected plan lists only tasks whose turns are still in the context. If it lists an active task you have no memory of (the conversation was rewound), retire it with timeline_tasks (status "retired") and start the work again.',
  guard: {
    multipleActive: 'Only one task may be active at a time: this call would leave {ids} all active. Finish or pause all but one first.',
    unstartedDone: 'Task {ids} has never started and cannot jump from pending to done. Set it active first, do the work, then mark it done. (Retiring a dropped plan is allowed without starting.)',
    bornDone: 'A new task ({ids}) cannot be created as done. Create it pending, then start and finish it in separate updates.',
  },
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
    discipline: 'Taskline discipline: {count} tasks are active at once ({ids}); their spans overlap, so folding cannot attribute them separately. Finish or pause all but one.',
    closingTimeline:
      'Set a finished task done with timeline_tasks in the same turn its work ends (the note travels in the same call); nothing else closes tasks for you. Fold only when a taskline nudge lists units.',
    timelineAbsent: 'Timeline is not enabled: task attribution is off and every conversation is an unattributed gap; folding still works. The task rules below do not apply.',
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
    headsNote: 'An open task\'s head is in the list: BEFORE folding it, write what is done, decided and still open into the task note (the Timeline note field) — the note stays with the task, the detail goes into the summary.',
    segmentReason: { checkpoint: 'a checkpoint', regenerated: 'a row the harness re-inserts', protected: 'protected content' },
    rest: '{count} more foldable units, about {tokens} tokens in all, older than these (task_read lists them); fold them too when the task no longer needs them.',
      suggest:
      'Call compress({ units: [{ unitId, summary }] }) in your next step, together with the rest of that step\'s calls — a step spent on compress alone costs one more request of the whole context. Which units to fold is your call: fold what the current step no longer needs, leave what it does. Compress neighbouring units in the same call: a unit you skip between two you compress splits the fold into several replacements. {spec}',
      autoFoldOn:
        'Units left unanswered for {turns} turns are folded by the engine (its summaries are worse than yours; compress them yourself).',
      fillsGaps: 'A unit you skip between two you compress is folded with them by the engine, and the result lists it under engineFolded.',
      autoFoldOff: 'Below the hard threshold of {hard}% the engine does not fold by itself: call compress yourself to handle these units. Past it the engine folds whatever it takes.',
  },
}

const zh = {
  tools: {
    task_read:
      '读取折叠单元。不带 unitId 时返回当前计划里全部可折叠单元的清单（id、标题、类型、token 数）——提示过期失联时的权威清单。带 `unitId`——compress 提示或该清单里的单元（"t-3"、"gap-42"）、任务 id、或带 seq 尾巴的 id（"t-3#120"）——返回该单元的轮清单与完整步骤清单（序号、本步字符数、至今累计字符数、摘录、该处能否作为切点），以及 `boundaries`——切分时可以作为一个部分终点的 seq——和 `splitEnd`，最后一段必须结束的序号。步骤超过一页时用 offset 翻页（返回 nextOffset）。间隙的内容也用它读取。',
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
  tracking: `## 用 taskline 折叠上下文

任务是归属的单位：每条消息都属于写下它时处于进行中的任务，折叠也遵守这一点。

折叠跟着增量走：攒够一步时，taskline 提示会列出它建议的单元——最近消费的那几个，约一步的量。在你的下一步里把它们和那一步的其它调用放在一起折（单独为 compress 停一步，会多付一次整段上下文），用一次 compress({ units: [{ unitId, summary }] })；更旧的单元留在原处，除非你需要它们被折叠。当前步骤还要用这些内容时，可以少折或拒绝。摘要按下面的摘要规格写。你的摘要比引擎的好；多轮未处理的单元会被引擎折叠，摘要会更差。
`,
  timelineDiscipline: `## 用 Timeline 维护任务的纪律

动手之前先判断这项工作是否值得建任务树：需要多个步骤、多个交付物、或会跨越多轮回复的工作，先用 timeline_tasks 建任务树再开工，让每一步都落在某个任务的区间里；一步就能答完、不需要多步工作的简单回复不建。不要等用户开口要求。

任务列表本身由 Timeline 插件维护（timeline_tree、timeline_tasks、timeline_pull）；taskline 从中推导归属、折叠和取回。Timeline 自己的指引负责建树与拆分；这一节写的是 Timeline 没有规定的顺序，违反规则的调用会被 taskline 的守卫拒绝。同一时间只有一个任务处于进行中——它就是折叠命名的单元——并且开始和完成分开更新：

- 开始做一项任务时，用 timeline_tasks 把它设为 active。同一时间只保持一个任务处于 active。
- 切换到另一项任务之前，先把当前任务设为 paused；回来时同样方式恢复。
- 任务做完的当轮就把它设为 done——不会有别人替你打勾——并在同一次调用里写 note：做了什么、定了什么、还剩什么。备注是任务的永久结论：任务列表里直接可读，变化时注入，也是你写摘要时「结论与决策」一段的底稿。
- 一次调用只改变一个任务的状态。绝不在一次调用里把多个任务设为完成——那样的批量正是折叠无法理清的。
- 退役不需要先经过进行中：作废计划时直接退役它的任务（subtree: true 连带整棵子树），先子后父。
`,
  ghostTask:
    '注入的计划只列上下文里仍然存在的轮次产生的任务。如果列出的 active 任务你在上下文里毫无印象（对话被回退过），用 timeline_tasks 把它退役（status "retired"）后重新开始。',
  guard: {
    multipleActive: '同一时间只能有一个任务处于进行中：这次调用会让 {ids} 同时 active。先把其余的设为 paused 或 done。',
    unstartedDone: '任务 {ids} 从未开始，不能从待开始直接变成完成。先设为 active，做完后再设为 done。（作废计划可以直接退役，不受此限制。）',
    bornDone: '新任务（{ids}）不能以完成状态创建。先以待开始创建，再按开始和完成两步更新。',
  },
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
    discipline: '任务纪律：有 {count} 个任务同时处于进行中（{ids}）；它们的区间重叠，折叠无法分别归属。先完成或暂停其余任务。',
    closingTimeline: '任务做完的当轮就用 timeline_tasks 把它设为 done（note 在同一次调用里写）；别的都不会替你关任务。只在 taskline 提示列出单元时折叠。',
    timelineAbsent: 'Timeline 未启用：任务归属不可用，对话按未归属间隙记录，折叠照常可用；下面的任务规则不适用。'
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
    headsNote: '清单里有开放任务的头部：折它之前，先把已做、已定、未完写进任务备注（Timeline 的 note 字段）——备注留在任务上，细节进摘要。',
    segmentReason: { checkpoint: '检查点', regenerated: '宿主重新注入的行', protected: '受保护内容' },
    rest: '更旧的还有 {count} 个可折单元，合计约 {tokens} tokens（task_read 里逐个列出）；任务不再需要时也可以一起折。',
    suggest: '在你的下一步里调用 compress({ units: [{ unitId, summary }] })，和那一步的其它调用放在一起——单独为 compress 停一步，会多付一次整段上下文。折哪些由你判断：当前步骤不再需要的折掉，还要用的留着。相邻的单元尽量在同一次调用中一起压缩：跳过中间某个单元会把一次折叠拆成多次替换。{spec}',
    autoFoldOn: '{turns} 轮内未处理的单元会由引擎自动折叠（引擎摘要不如你写的好，建议由模型自行压缩）。',
    fillsGaps: '压缩时跳过的中间单元由引擎一并折叠，返回里列在 engineFolded。',
    autoFoldOff: '硬阈值（{hard}%）以下引擎不会自动折叠：请你自己调用 compress 处理这些单元；到了硬阈值，引擎会不惜代价折叠。',
  },
}

export const dictionaries = { en, zh }
/** The standing instructions in the current language: the folding rhythm, the
 * Timeline discipline when Timeline is present, the shared summary spec, how to
 * read and recall. `timeline` is false while the Timeline plugin is absent —
 * the discipline names its tools and is not injected at all. */
export function trackingInstructions(preference, { timeline = false } = {}) {
  const t = texts(preference)
  const discipline = timeline ? `\n${t.timelineDiscipline}\n${t.ghostTask}` : ''
  return `${t.tracking}${discipline}\n${t.summarySpec.long}\n\n${t.trackingTail}`
}

/** The host texts in the current language. */
export function texts(preference) {
  return dictionaries[currentLanguage(preference)]
}

/** `texts()` plus `fill` in one call site, for the places that only format. */
export function tTexts(preference) {
  const dictionary = texts(preference)
  return { ...dictionary, fill: (template, params) => fill(template, params) }
}

