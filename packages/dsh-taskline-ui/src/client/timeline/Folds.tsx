/**
 * Fold and recall records, ported from the 0.2.0 folds page: folds grouped by
 * the task they belong to, one line each; recalls and prunes as report rows.
 * The translation follows our own 'taskline' dictionaries (the slot binds the
 * official 'timeline' namespace to the panel, which has no folds keys).
 */
import { useState } from 'react'
import type { ReactNode } from 'react'
import {
  Button,
  DisclosureRow,
  IconChevronDownOutlineRegular,
  IconChevronRightOutlineRegular,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives/client'

/** Records revealed per click of 显示更多. */
const GROUP_ROWS = 10

const EN: Record<string, string> = {
  'folds.label': 'Folds',
  'folds.totalTitle': 'Fold total',
  'folds.totalUnit': '×',
  'folds.recallsCount': '{count} recalls',
  'folds.noRecalls': 'No recalls',
  'folds.recalls': 'Recalls',
  'folds.heading': 'Fold records',
  'folds.unattributed': 'Unattributed',
  'folds.groupMeta': '{count}× · {before} → {after}',
  'folds.groupCount': '{count}×',
  'folds.unitsCount': '{count} units',
  'folds.hint': '{kind} · seq {from}–{to} · {by}',
  'folds.loose': 'Also replaced in this fold, no unit of their own ({count} nodes): seq {seqs}',
  'folds.modelSummary': 'model summary',
  'folds.engineSummary': 'engine summary',
  'folds.mixedSummary': 'model + engine summary',
  'folds.model': 'model',
  'folds.engine': 'engine',
  'folds.discarded': 'discarded',
  'folds.mixed': 'model + engine',
  'folds.external': 'DSH native',
  'folds.externalHint': 'Compacted by DSH itself (not by this plugin), seq {from}–{to}; shown for accounting, not counted as our saving',
  'folds.moreUnits': '{count} more units',
  'folds.rebilled': 'extra uncached {tokens}',
  'folds.rebilledHint': 'Cache-miss tokens the next request had to send because this fold rewrote the context prefix.',
  'fold.truncated': 'truncated',
  'folds.pruned': 'Pruned tool results',
  'folds.prunedOne': 'Pruned tool result',
  'folds.prunesCount': '{count} pruned',
  'folds.pruneHint': 'The middle of this tool result was cut in place; recall({ unitId: "pruned-{seq}", query }) returns passages of the original',
  'folds.noSummary': 'No summary available',
  'folds.recallQuery': 'query “{query}”',
  'folds.recallOriginal': 'original',
  'folds.recallHint': '{unit} · {what} · {chars} chars',
  'folds.chars': '{count} chars',
  'folds.noMatch': 'No matching records',
  'folds.empty': 'No folds yet',
  'folds.ledger': 'Cache hit rate',
  'folds.ledgerRequests': '{count} requests · {tokens} tokens sent',
  'folds.ledgerRepay': 're-billed after folds and prunes: {tokens} tokens ({percent})',
  'folds.ledgerOther': 'other misses (cache expiry, rewrites by other plugins): {tokens} tokens',
  'folds.emptyHint': 'Once a step of consumed content has grown foldable, the model folds it by task; the engine folds a step by itself after the wait',
  'kind.task': 'Task',
  'kind.task-segment': 'Task segment',
  'kind.task-partial': 'Partial fold',
  'kind.gap': 'Unattributed',
  'kind.summary-group': 'Re-fold',
  'kind.tool-result': 'Tool result',
  'kind.forced-span': 'Forced span',
  'kind.external': 'DSH native compaction',
  'tree.more': 'Show more ({count} left)',
  'tree.tryAnother': 'Try another keyword',
}

const ZH: Record<string, string> = {
  'folds.label': '折叠',
  'folds.totalTitle': '折叠合计',
  'folds.totalUnit': '次',
  'folds.recallsCount': '取回 {count} 次',
  'folds.noRecalls': '没有取回',
  'folds.recalls': '取回',
  'folds.heading': '折叠记录',
  'folds.unattributed': '未归属对话',
  'folds.groupMeta': '{count} 次 · {before} → {after}',
  'folds.groupCount': '{count} 次',
  'folds.unitsCount': '{count} 个单元',
  'folds.hint': '{kind} · seq {from}–{to} · {by}',
  'folds.loose': '本次折叠一并替换、不属于任何单元的 {count} 个节点：seq {seqs}',
  'folds.modelSummary': '模型摘要',
  'folds.engineSummary': '引擎摘要',
  'folds.mixedSummary': '模型 + 引擎摘要',
  'folds.model': '模型',
  'folds.engine': '引擎',
  'folds.discarded': '已丢弃',
  'folds.mixed': '模型 + 引擎',
  'folds.external': 'DSH 原生',
  'folds.externalHint': '由 DSH 自己压缩（不是本插件），seq {from}–{to}；只记账，不计入我们的节省',
  'folds.moreUnits': '另有 {count} 个单元',
  'folds.rebilled': '额外未命中 {tokens}',
  'folds.rebilledHint': '本次折叠改写了上下文前缀，下一个请求因此新增的缓存未命中 tokens。',
  'fold.truncated': '已截断',
  'folds.pruned': '裁剪的工具结果',
  'folds.prunedOne': '已裁剪的工具结果',
  'folds.prunesCount': '裁剪 {count} 次',
  'folds.pruneHint': '这个工具结果的中段已被原地裁剪；用 recall({ unitId: "pruned-{seq}", query }) 取回原文里命中的段落',
  'folds.noSummary': '没有可用摘要',
  'folds.recallQuery': '查询「{query}」',
  'folds.recallOriginal': '原文',
  'folds.recallHint': '{unit} · {what} · {chars} 字',
  'folds.chars': '{count} 字',
  'folds.noMatch': '没有匹配的记录',
  'folds.empty': '还没有折叠记录',
  'folds.ledger': '缓存命中率',
  'folds.ledgerRequests': '{count} 次请求 · 发送 {tokens} tokens',
  'folds.ledgerRepay': '折叠与裁剪后的重付：{tokens} tokens（{percent}）',
  'folds.ledgerOther': '其它未命中（缓存过期、别的插件改写）：{tokens} tokens',
  'folds.emptyHint': '可折叠的内容攒够一步后，模型按任务折叠；等待轮数过后由引擎折一步',
  'kind.task': '任务',
  'kind.task-segment': '任务分段',
  'kind.task-partial': '部分折叠',
  'kind.gap': '未归属对话',
  'kind.summary-group': '再折叠',
  'kind.tool-result': '工具结果',
  'kind.forced-span': '强制区间',
  'kind.external': 'DSH 原生压缩',
  'tree.more': '显示更多（剩余 {count}）',
  'tree.tryAnother': '换个关键词试试',
}

export type FoldT = (key: string, params?: Record<string, unknown>) => string

/** Build the translator for the folds page from the active UI language. */
export function foldsTranslator(locale: string): FoldT {
  const dict = locale.startsWith('zh') ? ZH : EN
  return (key, params) => {
    let text = dict[key] ?? EN[key] ?? key
    if (params !== undefined) {
      for (const [name, value] of Object.entries(params)) text = text.replace(`{${name}}`, String(value ?? ''))
    }
    return text
  }
}

export function formatTokens(value: number | null | undefined): string {
  if (value === null || value === undefined || !Number.isFinite(value) || value <= 0) return '0'
  if (value >= 1000000) return `${(value / 1000000).toFixed(1)}m`
  if (value >= 1000) return `${(value / 1000).toFixed(1)}k`
  return String(Math.round(value))
}

function kindLabel(kind: string, t: FoldT): string {
  return t(`kind.${kind}`)
}

export interface FoldUnit {
  id?: string
  unitId?: string
  kind?: string
  taskId?: string | null
  title?: string
  fromSeq?: number
  toSeq?: number
  tokens?: number
  afterTokens?: number
  by?: string
  summary?: string
  truncated?: boolean
  discarded?: boolean
}

export interface FoldRecord {
  unitId?: string
  kind?: string
  taskId?: string | null
  title?: string
  fromSeq?: number
  toSeq?: number
  span?: { fromSeq: number; toSeq: number }
  loose?: number[]
  by?: string
  tokens?: number
  afterTokens?: number
  summary?: string
  tier?: number
  counted?: boolean
  rebilled?: number | null
  atSeq?: number
  units?: FoldUnit[]
}

export interface RecallRecord {
  unitId: string
  query: string | null
  chars: number
  atSeq?: number
}

export interface PruneRecord {
  seq: number
  taskId?: string | null
  tool?: string | null
  before?: number | null
  after?: number | null
  atSeq?: number
}

export interface FoldTaskRow {
  id: string
  title?: string
}

function foldTotals(folds: FoldRecord[]): { tokens: number; after: number; count: number } {
  let tokens = 0
  let after = 0
  for (const fold of folds) {
    tokens += fold.tokens ?? 0
    after += fold.afterTokens ?? 0
  }
  return { tokens, after, count: folds.length }
}

/** What one unit of a fold held and holds now; null when the record kept no size of its own. */
function unitSizes(fold: FoldRecord, unit: FoldUnit): { tokens: number; after: number } | null {
  if (Number.isFinite(unit.tokens) && Number.isFinite(unit.afterTokens)) return { tokens: unit.tokens as number, after: unit.afterTokens as number }
  const lead = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units[0] : (fold as unknown as FoldUnit)
  if ((unit.id ?? unit.unitId) === (lead.id ?? lead.unitId) && Number.isFinite(fold.tokens) && Number.isFinite(fold.afterTokens)) {
    return { tokens: fold.tokens as number, after: fold.afterTokens as number }
  }
  return null
}

interface Entry {
  fold: FoldRecord
  units: FoldUnit[]
  taskId: string | null
}

/** One fold as one task's part of it: that task's units, sizes and sections. */
function FoldRow({ entry, titleOf, t }: { entry: Entry; titleOf: Map<string, string>; t: FoldT }): ReactNode {
  const { fold, units, taskId } = entry
  const [open, setOpen] = useState(false)
  const first = units[0]
  const title = units.length > 1
    ? t('folds.unitsCount', { count: units.length })
    : first.title || (first.taskId ? titleOf.get(first.taskId) : null) || kindLabel(first.kind ?? 'task', t)
  // Sizes the record kept per unit; a row of an old record without them shows none.
  const sized = units.map((unit) => unitSizes(fold, unit)).filter(Boolean) as { tokens: number; after: number }[]
  const tokens = sized.reduce((sum, size) => sum + size.tokens, 0)
  const after = sized.reduce((sum, size) => sum + size.after, 0)
  // Who wrote this row's sections: the model, the engine, or both. `counted: false`
  // marks a compaction DSH ran without us (`by: 'external'`): shown so the page
  // accounts for the context, never counted as our saving.
  const external = fold.counted === false || fold.by === 'external'
  const writers = new Set(units.map((unit) => unit.by ?? fold.by))
  const by = external ? 'external' : writers.size > 1 ? 'mixed' : (writers.has('model') ? 'model' : 'engine')
  const span = fold.span ?? { fromSeq: fold.fromSeq, toSeq: fold.toSeq }
  const loose = Array.isArray(fold.loose) ? fold.loose.length : 0
  const hint = external
    ? t('folds.externalHint', { from: span.fromSeq, to: span.toSeq })
    : t('folds.hint', { kind: kindLabel(first.kind ?? 'task', t), from: span.fromSeq, to: span.toSeq, by: by === 'model' ? t('folds.modelSummary') : by === 'engine' ? t('folds.engineSummary') : t('folds.mixedSummary') })
  return (
    <li className="taskline-annotation taskline-annotation-compact" data-kind={first.kind}>
      <button type="button" className="taskline-report-link" title={hint} aria-expanded={open ? 'true' : undefined} onClick={() => { setOpen((value) => !value) }}>
        <strong title={title}>{title}</strong>
        <Tag tone={by === 'engine' ? 'quiet' : by === 'external' ? 'neutral' : 'info'}>{by === 'model' ? t('folds.model') : by === 'engine' ? t('folds.engine') : by === 'external' ? t('folds.external') : t('folds.mixed')}</Tag>
        {sized.length > 0 ? <span className="taskline-fold-badge">{formatTokens(tokens)} → {formatTokens(after)}</span> : null}
        {Math.round(fold.tier ?? 1) >= 2 ? <span className="taskline-fold-badge">T{Math.round(fold.tier ?? 1)}</span> : null}
        {/* One fold re-bills once: shown on the row of the task the record leads with. */}
        {fold.rebilled !== null && fold.rebilled !== undefined && fold.rebilled > 0 && (taskId ?? null) === (fold.taskId ?? null) ? (
          <span className="taskline-fold-rebill" title={t('folds.rebilledHint')}>{t('folds.rebilled', { tokens: formatTokens(fold.rebilled) })}</span>
        ) : null}
      </button>
      {open ? (
        <div className="taskline-fold-body">
          <div className="taskline-report-meta">{hint}</div>
          {loose > 0 ? <div className="taskline-report-meta">{t('folds.loose', { count: loose, seqs: (fold.loose ?? []).slice(0, 8).join(', ') + (loose > 8 ? ', …' : '') })}</div> : null}
          {units.map((unit) => (
            <div key={unit.id ?? unit.unitId} className="taskline-fold-unit">
              <div className="taskline-report-meta">
                {unit.id ?? unit.unitId} · seq {unit.fromSeq}–{unit.toSeq} · {unit.by === 'model' ? t('folds.model') : t('folds.engine')}{unit.truncated === true ? ` · ${t('fold.truncated')}` : ''}{unit.discarded === true ? ` · ${t('folds.discarded')}` : ''}
              </div>
              <div className="taskline-fold-summary">{unit.summary || fold.summary || t('folds.noSummary')}</div>
            </div>
          ))}
        </div>
      ) : null}
    </li>
  )
}

/** `older` disclosure replaced by a 显示更多 button: long groups page in place. */
function More({ remaining, onMore, t }: { remaining: number; onMore: () => void; t: FoldT }): ReactNode {
  return remaining > 0 ? (
    <li className="taskline-more-row">
      <Button variant="ghost" size="sm" className="taskline-more" onClick={onMore}>{t('tree.more', { count: remaining })}</Button>
    </li>
  ) : null
}

function FoldGroup({ name, entries, titleOf, filtering, t }: { name: string; entries: Entry[]; titleOf: Map<string, string>; filtering: boolean; t: FoldT }): ReactNode {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(GROUP_ROWS)
  const expanded = open || filtering
  const sized = entries.flatMap((entry) => entry.units.map((unit) => unitSizes(entry.fold, unit))).filter(Boolean) as { tokens: number; after: number }[]
  const tokens = sized.reduce((sum, size) => sum + size.tokens, 0)
  const after = sized.reduce((sum, size) => sum + size.after, 0)
  const meta = sized.length > 0 ? t('folds.groupMeta', { count: entries.length, before: formatTokens(tokens), after: formatTokens(after) }) : t('folds.groupCount', { count: entries.length })
  return (
    <div className="taskline-group taskline-fold-group">
      <DisclosureRow
        icon={expanded ? <IconChevronDownOutlineRegular size={16} /> : <IconChevronRightOutlineRegular size={16} />}
        title={name}
        open={expanded}
        expandable
        expandOnRowClick
        onToggle={() => { setOpen((value) => !value) }}
        keepContentWhenOpen
        collapsedContent={<span className="taskline-muted taskline-group-meta">{meta}</span>}
      />
      {expanded ? (
        <ul className="taskline-annotation-list taskline-group-body">
          {entries.slice(0, limit).map((entry, index) => <FoldRow key={`${entry.fold.atSeq}-${entry.taskId ?? 'gap'}-${index}`} entry={entry} titleOf={titleOf} t={t} />)}
          <More remaining={entries.length - limit} onMore={() => { setLimit((value) => value + GROUP_ROWS) }} t={t} />
        </ul>
      ) : null}
    </div>
  )
}

function RecallRow({ recall, taskTitle, t }: { recall: RecallRecord; taskTitle?: string | null; t: FoldT }): ReactNode {
  const what = recall.query ? t('folds.recallQuery', { query: recall.query }) : t('folds.recallOriginal')
  const hint = t('folds.recallHint', { unit: recall.unitId, what, chars: recall.chars })
  return (
    <li className="taskline-annotation taskline-annotation-compact">
      <button type="button" className="taskline-report-link" title={hint}>
        <strong>{taskTitle ?? recall.unitId}</strong>
        <Tag tone="neutral">{recall.query ? t('folds.recallQuery', { query: recall.query }) : t('folds.recallOriginal')}</Tag>
        <span className="taskline-muted">{t('folds.chars', { count: recall.chars })}</span>
      </button>
    </li>
  )
}

function PruneRow({ prune, taskTitle, t }: { prune: PruneRecord; taskTitle?: string | null; t: FoldT }): ReactNode {
  const sized = Number.isFinite(prune.before) && Number.isFinite(prune.after)
  return (
    <li className="taskline-annotation taskline-annotation-compact" data-kind="prune">
      <button type="button" className="taskline-report-link" title={t('folds.pruneHint', { seq: prune.seq })}>
        <strong>{taskTitle ?? t('folds.prunedOne')}</strong>
        <Tag tone="neutral">{`pruned-${prune.seq}`}</Tag>
        <span className="taskline-muted">{[prune.tool, sized ? `${formatTokens(prune.before)} → ${formatTokens(prune.after)}` : null].filter(Boolean).join(' · ')}</span>
      </button>
    </li>
  )
}

/** Pruned tool results, grouped by the task that owns them, newest first. */
function PruneGroup({ name, prunes, titleOf, filtering, t }: { name: string; prunes: PruneRecord[]; titleOf: Map<string, string>; filtering: boolean; t: FoldT }): ReactNode {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(GROUP_ROWS)
  const expanded = open || filtering
  return (
    <div className="taskline-group taskline-prune-group">
      <DisclosureRow
        icon={expanded ? <IconChevronDownOutlineRegular size={16} /> : <IconChevronRightOutlineRegular size={16} />}
        title={name}
        open={expanded}
        expandable
        expandOnRowClick
        onToggle={() => { setOpen((value) => !value) }}
        keepContentWhenOpen
        collapsedContent={<span className="taskline-muted taskline-group-meta">{t('folds.groupCount', { count: prunes.length })}</span>}
      />
      {expanded ? (
        <ul className="taskline-annotation-list taskline-group-body">
          {prunes.slice(0, limit).map((prune, index) => <PruneRow key={`prune-${prune.atSeq}-${index}`} prune={prune} taskTitle={prune.taskId ? titleOf.get(prune.taskId) ?? prune.taskId : null} t={t} />)}
          <More remaining={prunes.length - limit} onMore={() => { setLimit((value) => value + GROUP_ROWS) }} t={t} />
        </ul>
      ) : null}
    </div>
  )
}

/** The task a recalled unit belonged to: `t-1#8` → `t-1`, a gap stays unattributed. */
function taskOfUnit(unitId: unknown): string | null {
  const match = /^(t-[\d.]+?)(#.*)?$/.exec(String(unitId ?? ''))
  return match === null ? null : match[1]
}

function RecallGroup({ name, recalls, titleOf, filtering, t }: { name: string; recalls: RecallRecord[]; titleOf: Map<string, string>; filtering: boolean; t: FoldT }): ReactNode {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(GROUP_ROWS)
  const expanded = open || filtering
  const titleFor = (recall: RecallRecord) => titleOf.get(recall.unitId) ?? titleOf.get(taskOfUnit(recall.unitId) ?? '') ?? null
  return (
    <div className="taskline-group taskline-recall-group">
      <DisclosureRow
        icon={expanded ? <IconChevronDownOutlineRegular size={16} /> : <IconChevronRightOutlineRegular size={16} />}
        title={name}
        open={expanded}
        expandable
        expandOnRowClick
        onToggle={() => { setOpen((value) => !value) }}
        keepContentWhenOpen
        collapsedContent={<span className="taskline-muted taskline-group-meta">{t('folds.groupCount', { count: recalls.length })}</span>}
      />
      {expanded ? (
        <ul className="taskline-annotation-list taskline-group-body">
          {recalls.slice(0, limit).map((recall, index) => <RecallRow key={`recall-${index}`} recall={recall} taskTitle={titleFor(recall)} t={t} />)}
          <More remaining={recalls.length - limit} onMore={() => { setLimit((value) => value + GROUP_ROWS) }} t={t} />
        </ul>
      ) : null}
    </div>
  )
}

export function Folds({
  folds: allFolds,
  recalls: allRecalls,
  prunes: allPrunes = [],
  tasks,
  ledger = null,
  query = '',
  locale,
}: {
  folds: FoldRecord[]
  recalls: RecallRecord[]
  prunes?: PruneRecord[]
  tasks: FoldTaskRow[]
  ledger?: { hitRate?: number | null; requests: number; input: number; compRepay: number; compShare?: number; other: number } | null
  query?: string
  locale: string
}): ReactNode {
  const t = foldsTranslator(locale)
  const titleOf = new Map((tasks ?? []).map((task) => [task.id, task.title ?? task.id]))
  const needle = query.trim().toLowerCase()
  const filtering = needle !== ''
  // Filter by the task a record belongs to and by the record's own title.
  const foldMatches = (fold: FoldRecord) => needle === ''
    || (fold.title ?? '').toLowerCase().includes(needle)
    || (fold.taskId ? (titleOf.get(fold.taskId) ?? '').toLowerCase().includes(needle) : false)
    || (Array.isArray(fold.units) && fold.units.some((unit) => (unit.title ?? '').toLowerCase().includes(needle)))
  const recallMatches = (recall: RecallRecord) => needle === ''
    || (titleOf.get(recall.unitId) ?? '').toLowerCase().includes(needle)
    || (taskOfUnit(recall.unitId) ? (titleOf.get(taskOfUnit(recall.unitId) as string) ?? '').toLowerCase().includes(needle) : false)
    || (recall.query ?? '').toLowerCase().includes(needle)
  const pruneMatches = (prune: PruneRecord) => needle === ''
    || (prune.tool ?? '').toLowerCase().includes(needle)
    || (prune.taskId ? (titleOf.get(prune.taskId) ?? '').toLowerCase().includes(needle) : false)
  const folds = filtering ? allFolds.filter(foldMatches) : allFolds
  const recalls = filtering ? allRecalls.filter(recallMatches) : allRecalls
  const prunes = filtering ? allPrunes.filter(pruneMatches) : allPrunes
  if (folds.length === 0 && recalls.length === 0 && prunes.length === 0) {
    if (filtering) {
      return <div className="taskline-empty"><p>{t('folds.noMatch')}</p><p className="taskline-muted">{t('tree.tryAnother')}</p></div>
    }
    return (
      <div className="taskline-empty">
        <p>{t('folds.empty')}</p>
        <p className="taskline-muted">{t('folds.emptyHint')}</p>
      </div>
    )
  }
  // Group by owning task, newest fold first (the wire list is newest first already).
  // Split every fold into its parts per task: a batch that covered several tasks
  // is shown under each of them, with that task's units only (review #56).
  const entries: Entry[] = []
  for (const fold of folds) {
    const units = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units : [fold as unknown as FoldUnit]
    const byTask = new Map<string | null, FoldUnit[]>()
    for (const unit of units) {
      const key = unit.taskId ?? null
      const list = byTask.get(key) ?? []
      list.push(unit)
      byTask.set(key, list)
    }
    for (const [taskId, list] of byTask) entries.push({ fold, taskId, units: list })
  }
  const groups = new Map<string | null, Entry[]>()
  for (const entry of entries) {
    const key = entry.taskId ?? null
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key)!.push(entry)
  }
  const totals = foldTotals(folds)
  // Recalls group by the task their unit belonged to, newest first.
  const recallGroups = new Map<string | null, RecallRecord[]>()
  for (const recall of recalls) {
    const key = taskOfUnit(recall.unitId)
    if (!recallGroups.has(key)) recallGroups.set(key, [])
    recallGroups.get(key)!.push(recall)
  }
  // Pruned tool results group by the task that owns them, newest first.
  const pruneGroups = new Map<string | null, PruneRecord[]>()
  for (const prune of prunes) {
    const key = prune.taskId ?? null
    if (!pruneGroups.has(key)) pruneGroups.set(key, [])
    pruneGroups.get(key)!.push(prune)
  }
  return (
    <section className="taskline-folds" aria-label={t('folds.label')}>
      {folds.length > 0 ? (
        <div className="taskline-overview taskline-fold-total">
          <div className="taskline-overview-title">
            <strong>{t('folds.totalTitle')}</strong>
          </div>
          <div className="taskline-overall">
            <strong>{totals.count}<span>{t('folds.totalUnit')}</span></strong>
          </div>
          <div className="taskline-task-stats">
            <span>{recalls.length > 0 ? t('folds.recallsCount', { count: recalls.length }) : t('folds.noRecalls')}</span>
            {prunes.length > 0 ? <span>{t('folds.prunesCount', { count: prunes.length })}</span> : null}
            <span>{formatTokens(totals.tokens)} → {formatTokens(totals.after)} tokens</span>
          </div>
        </div>
      ) : null}
      {ledger !== null && ledger !== undefined && ledger.hitRate !== null && ledger.hitRate !== undefined ? (
        <div className="taskline-overview taskline-cache-ledger">
          <div className="taskline-overview-title">
            <strong>{t('folds.ledger')}</strong>
          </div>
          <div className="taskline-overall">
            <strong>{`${Math.round((ledger.hitRate ?? 0) * 1000) / 10}%`}</strong>
          </div>
          <div className="taskline-task-stats">
            <span>{t('folds.ledgerRequests', { count: ledger.requests, tokens: formatTokens(ledger.input) })}</span>
            <span>{t('folds.ledgerRepay', { tokens: formatTokens(ledger.compRepay), percent: `${Math.round((ledger.compShare ?? 0) * 1000) / 10}%` })}</span>
            <span>{t('folds.ledgerOther', { tokens: formatTokens(ledger.other) })}</span>
          </div>
        </div>
      ) : null}
      {recalls.length > 0 ? (
        <>
          <h3 className="taskline-heading">{t('folds.recalls')}</h3>
          {[...recallGroups.entries()].map(([taskId, list]) => (
            <RecallGroup key={taskId ?? 'gap'} name={taskId === null ? t('folds.unattributed') : (titleOf.get(taskId) ?? taskId)} recalls={list} titleOf={titleOf} filtering={filtering} t={t} />
          ))}
        </>
      ) : null}
      {prunes.length > 0 ? (
        <>
          <h3 className="taskline-heading">{t('folds.pruned')}</h3>
          {[...pruneGroups.entries()].map(([taskId, list]) => (
            <PruneGroup key={taskId ?? 'none'} name={taskId === null ? t('folds.unattributed') : (titleOf.get(taskId) ?? taskId)} prunes={list} titleOf={titleOf} filtering={filtering} t={t} />
          ))}
        </>
      ) : null}
      {folds.length > 0 ? (
        <>
          <h3 className="taskline-heading">{t('folds.heading')}</h3>
          {[...groups.entries()].map(([taskId, list]) => (
            <FoldGroup key={taskId ?? 'gap'} name={taskId === null ? t('folds.unattributed') : (titleOf.get(taskId) ?? taskId)} entries={list} titleOf={titleOf} filtering={filtering} t={t} />
          ))}
        </>
      ) : null}
    </section>
  )
}
