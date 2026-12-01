/** Fold and recall records: folds grouped by the task they belong to, one line each; recalls as report rows. */
import { useState } from 'react'
import { Button, DisclosureRow, IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, Tag } from '@deepseek-ai/dsh-client-ui-primitives'

import { foldTotals, formatTokens, kindLabel, unitSizes } from './format.js'

/** Records revealed per click of 显示更多. */
const GROUP_ROWS = 10

/** One fold as one task's part of it: that task's units, sizes and sections. */
function FoldRow({ entry, titleOf, t }) {
  const { fold, units, taskId } = entry
  const [open, setOpen] = useState(false)
  const first = units[0]
  const title = units.length > 1
    ? t('folds.unitsCount', { count: units.length })
    : first.title || (first.taskId ? titleOf.get(first.taskId) : null) || kindLabel(first.kind, t)
  // Sizes the record kept per unit; a row of an old record without them shows none.
  const sized = units.map((unit) => unitSizes(fold, unit)).filter(Boolean)
  const tokens = sized.reduce((sum, size) => sum + size.tokens, 0)
  const after = sized.reduce((sum, size) => sum + size.after, 0)
  // Who wrote this row's sections: the model, the engine, or both. `counted: false`
  // marks a compaction DSH ran without us (`by: 'external'`): shown so the page
  // accounts for the context, never counted as our saving.
  const external = fold.counted === false || fold.by === 'external'
  const writers = new Set(units.map((unit) => unit.by ?? fold.by))
  const by = external ? 'external' : writers.size > 1 ? 'mixed' : (writers.has('model') ? 'model' : 'engine')
  // The range shown is the range replaced: a batch's span is wider than its
  // first unit, and `tokens` counts the whole span (review #54).
  const span = fold.span ?? { fromSeq: fold.fromSeq, toSeq: fold.toSeq }
  const loose = Array.isArray(fold.loose) ? fold.loose.length : 0
  const hint = external
    ? t('folds.externalHint', { from: span.fromSeq, to: span.toSeq })
    : t('folds.hint', { kind: kindLabel(first.kind, t), from: span.fromSeq, to: span.toSeq, by: by === 'model' ? t('folds.modelSummary') : by === 'engine' ? t('folds.engineSummary') : t('folds.mixedSummary') })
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
          {loose > 0 ? <div className="taskline-report-meta">{t('folds.loose', { count: loose, seqs: fold.loose.slice(0, 8).join(', ') + (loose > 8 ? ', …' : '') })}</div> : null}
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
function More({ remaining, onMore, t }) {
  return remaining > 0 ? (
    <li className="taskline-more-row">
      <Button variant="ghost" size="sm" className="taskline-more" onClick={onMore}>{t('tree.more', { count: remaining })}</Button>
    </li>
  ) : null
}

function FoldGroup({ name, entries, titleOf, filtering, t }) {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(GROUP_ROWS)
  const expanded = open || filtering
  const sized = entries.flatMap((entry) => entry.units.map((unit) => unitSizes(entry.fold, unit))).filter(Boolean)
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

function RecallRow({ recall, taskTitle, t }) {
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
function PruneRow({ prune, taskTitle, t }) {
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
function PruneGroup({ name, prunes, titleOf, filtering, t }) {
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
function taskOfUnit(unitId) {
  const match = /^(t-[\d.]+?)(#.*)?$/.exec(String(unitId ?? ''))
  return match === null ? null : match[1]
}

function RecallGroup({ name, recalls, titleOf, filtering, t }) {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(GROUP_ROWS)
  const expanded = open || filtering
  const titleFor = (recall) => titleOf.get(recall.unitId) ?? titleOf.get(taskOfUnit(recall.unitId) ?? '')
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

const formatPercent = (value) => `${Math.round((value ?? 0) * 1000) / 10}%`

export function Folds({ folds: allFolds, recalls: allRecalls, prunes: allPrunes = [], tasks, ledger = null, query = '', t }) {
  const titleOf = new Map((tasks ?? []).map((task) => [task.id, task.title]))
  const needle = query.trim().toLowerCase()
  const filtering = needle !== ''
  // Filter by the task a record belongs to and by the record's own title.
  const foldMatches = (fold) => needle === ''
    || (fold.title ?? '').toLowerCase().includes(needle)
    || (titleOf.get(fold.taskId) ?? '').toLowerCase().includes(needle)
    || (Array.isArray(fold.units) && fold.units.some((unit) => (unit.title ?? '').toLowerCase().includes(needle)))
  const recallMatches = (recall) => needle === ''
    || (titleOf.get(recall.unitId) ?? '').toLowerCase().includes(needle)
    || (titleOf.get(taskOfUnit(recall.unitId) ?? '') ?? '').toLowerCase().includes(needle)
    || (recall.query ?? '').toLowerCase().includes(needle)
  const pruneMatches = (prune) => needle === ''
    || (prune.tool ?? '').toLowerCase().includes(needle)
    || (titleOf.get(prune.taskId) ?? '').toLowerCase().includes(needle)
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
  const entries = []
  for (const fold of folds) {
    const units = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units : [fold]
    const byTask = new Map()
    for (const unit of units) {
      const key = unit.taskId ?? null
      const list = byTask.get(key) ?? []
      list.push(unit)
      byTask.set(key, list)
    }
    for (const [taskId, list] of byTask) entries.push({ fold, taskId, units: list })
  }
  const groups = new Map()
  for (const entry of entries) {
    const key = entry.taskId ?? null
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(entry)
  }
  const totals = foldTotals(folds)
  // Recalls group by the task their unit belonged to, newest first.
  const recallGroups = new Map()
  for (const recall of recalls) {
    const key = taskOfUnit(recall.unitId)
    if (!recallGroups.has(key)) recallGroups.set(key, [])
    recallGroups.get(key).push(recall)
  }
  // Pruned tool results group by the task that owns them, newest first.
  const pruneGroups = new Map()
  for (const prune of prunes) {
    const key = prune.taskId ?? null
    if (!pruneGroups.has(key)) pruneGroups.set(key, [])
    pruneGroups.get(key).push(prune)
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
      {/* The cache ledger: what the requests sent, how much of it was served from the cache, and how much of the rest the folds and prunes re-billed (input = cached + new content + re-bill + other). */}
      {ledger !== null && ledger !== undefined && ledger.hitRate !== null && ledger.hitRate !== undefined ? (
        <div className="taskline-overview taskline-cache-ledger">
          <div className="taskline-overview-title">
            <strong>{t('folds.ledger')}</strong>
          </div>
          <div className="taskline-overall">
            <strong>{formatPercent(ledger.hitRate)}</strong>
          </div>
          <div className="taskline-task-stats">
            <span>{t('folds.ledgerRequests', { count: ledger.requests, tokens: formatTokens(ledger.input) })}</span>
            <span>{t('folds.ledgerRepay', { tokens: formatTokens(ledger.compRepay), percent: formatPercent(ledger.compShare) })}</span>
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
