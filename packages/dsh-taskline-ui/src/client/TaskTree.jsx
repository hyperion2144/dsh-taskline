/**
 * Task tree in the timeline plugin's shape: an overview card (progress, status,
 * fold totals) and a nested list with connector lines, disclosure carets, status
 * leaves, status tags, fold badges, and a small progress bar per group.
 */
import { useMemo, useState } from 'react'
import { Button, DisclosureRow, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, Tag } from '@deepseek-ai/dsh-client-ui-primitives'

import { StatusTag, foldTotals, formatProgress, formatTokens, isOpen, measureTasks, statusLabel, unitTotals } from './format.js'
import { Progress } from './Progress.jsx'

/** Fold badge for one task: its own units of the folds that covered it. */
function FoldBadge({ folds, sizeTokens = null, t }) {
  // Nothing folded yet: show what is still on the surface to fold, in the same
  // badge as the before → after of a fold.
  if (folds.length === 0) {
    return Number.isFinite(sizeTokens) && sizeTokens > 0
      ? <span className="taskline-fold-badge">{t('badge.unfolded', { tokens: formatTokens(sizeTokens) })}</span>
      : null
  }
  const totals = unitTotals(folds)
  const partial = folds.some(({ unit }) => unit.kind === 'task-partial' || unit.kind === 'task-segment' || unit.kind === 'forced-span')
  // A record that kept no size for this task's units shows no numbers at all.
  const text = totals.tokens === null || totals.after === null
    ? t('badge.foldedPlain')
    : partial && totals.after >= totals.tokens
      ? t('badge.partial', { count: folds.length })
      : t('badge.folded', { before: formatTokens(totals.tokens), after: formatTokens(totals.after) })
  // A task folded by discard keeps no summary: say so next to the fold badge,
  // or the row looks like an ordinary fold whose text went missing.
  const discarded = folds.some(({ unit }) => unit.discarded === true)
  return (<>
    <span className="taskline-fold-badge" data-partial={partial ? 'true' : undefined} title={folds.map(({ unit }) => unit.summary || unit.title).join('\n\n')}>{text}</span>
    {discarded ? <Tag tone="quiet">{t('folds.discarded')}</Tag> : null}
  </>)
}

function Leaf({ status }) {
  return (
    <span className="taskline-leaf" data-status={status} aria-hidden="true">
      {status === 'done' || status === 'retired' ? <IconCheckOutlineRegular size={14} /> : <span className="taskline-status-dot" />}
    </span>
  )
}

/** A collapsed-by-default status group with the Harness disclosure header. */
/** Rows revealed per click of 显示更多; a long group never dumps at once. */
export const PAGE = 10

/** A status group: collapsed by default, paged when open, open while filtering. */
function StatusGroup({ title, items, render, tone, filtering, t }) {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(PAGE)
  const expanded = open || filtering
  const shown = expanded ? items.slice(0, limit) : []
  return (
    <div className="taskline-group" data-tone={tone}>
      <DisclosureRow
        icon={expanded ? <IconChevronDownOutlineRegular size={16} /> : <IconChevronRightOutlineRegular size={16} />}
        title={title}
        open={expanded}
        expandable
        expandOnRowClick
        onToggle={() => { setOpen((value) => !value) }}
        keepContentWhenOpen
        collapsedContent={<span className="taskline-count">{items.length}</span>}
      />
      {expanded ? (
        <ul className="taskline-tasks taskline-group-body">
          {shown.map(render)}
          {items.length > shown.length ? (
            <li className="taskline-more-row">
              <Button variant="ghost" size="sm" className="taskline-more" onClick={() => { setLimit((value) => value + PAGE) }}>{t('tree.more', { count: items.length - shown.length })}</Button>
            </li>
          ) : null}
        </ul>
      ) : null}
    </div>
  )
}

export function TaskTree({ tasks: allTasks, folds, requests = [], selectedId, onSelect, query = '', timeline = true, t }) {
  // A pause or continue the user asked for and the model has not applied yet.
  const waitingOf = new Map(requests.filter((request) => request.outcome === 'pending').map((request) => [request.id, request]))
  const [collapsed, setCollapsed] = useState(() => new Set())
  const needle = query.trim().toLowerCase()
  // Filtering keeps a task when it or any descendant matches; the matching set
  // decides what the groups and the tree render.
  const matches = useMemo(() => {
    const set = new Set()
    if (needle === '') return set
    for (const task of allTasks) {
      if (task.title.toLowerCase().includes(needle) || (task.note ?? '').toLowerCase().includes(needle)) set.add(task.id)
    }
    // ancestors of matches stay so the tree keeps its shape
    const byId = new Map(allTasks.map((task) => [task.id, task]))
    for (const id of [...set]) {
      let parent = byId.get(id)?.parentTaskId ?? null
      while (parent !== null && !set.has(parent)) {
        set.add(parent)
        parent = byId.get(parent)?.parentTaskId ?? null
      }
    }
    return set
  }, [allTasks, needle])
  const filtering = needle !== ''
  const tasks = filtering ? allTasks.filter((task) => matches.has(task.id)) : allTasks
  // The overview always describes the whole session; filtering only narrows the rows.
  const measures = useMemo(() => measureTasks(allTasks), [allTasks])
  const childrenOf = useMemo(() => {
    const map = new Map()
    for (const task of tasks) {
      const list = map.get(task.parentTaskId ?? null) ?? []
      list.push(task)
      map.set(task.parentTaskId ?? null, list)
    }
    return map
  }, [tasks])
  const foldsOf = useMemo(() => {
    // A batch that covered several tasks contributes its own unit to each of them.
    const map = new Map()
    for (const fold of folds) {
      const units = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units : [fold]
      for (const unit of units) {
        if (unit.taskId === null || unit.taskId === undefined) continue
        const list = map.get(unit.taskId) ?? []
        list.push({ fold, unit })
        map.set(unit.taskId, list)
      }
    }
    return map
  }, [folds])
  const toggle = (id) => setCollapsed((current) => {
    const next = new Set(current)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    return next
  })
  const overall = measures.get(null)
  const allRoots = childrenOf.get(null) ?? []
  // Roots by status: planned and in progress stay open, done and retired fold away.
  const inProgress = allRoots.filter((task) => isOpen(task.status))
  // Closed groups read most-recently-finished first: the task just done is on the first page.
  const byCompletion = (left, right) => (right.endSeq ?? 0) - (left.endSeq ?? 0)
  const doneRoots = allRoots.filter((task) => task.status === 'done').sort(byCompletion)
  const retiredRoots = allRoots.filter((task) => task.status === 'retired').sort(byCompletion)
  const doneLeaves = Math.round(overall.progress * overall.leaves)
  const totals = foldTotals(folds)
  const status = overall.status

  const rowOf = (task) => {
    if (task === undefined) return null
    const nested = childrenOf.has(task.id)
    const measure = measures.get(task.id) ?? overall
    const expanded = !collapsed.has(task.id)
    const ownFolds = foldsOf.get(task.id) ?? []
    const selected = task.id === selectedId
    return (
      <li key={task.id}>
        <div className="taskline-task" data-status={measure.status} data-selected={selected ? 'true' : undefined} data-closed={measure.status === 'done' || measure.status === 'retired' ? 'true' : undefined}>
          {nested ? (
            <button type="button" className="taskline-disclosure" aria-label={task.title} aria-expanded={expanded} onClick={() => { toggle(task.id) }}>
              <span className="taskline-caret" data-expanded={expanded ? 'true' : undefined}><IconChevronRightOutlineRegular size={14} /></span>
            </button>
          ) : (
            <Leaf status={task.status} />
          )}
          <button type="button" className="taskline-task-title" data-task-id={task.id} onClick={() => { onSelect?.(task.id) }} title={statusLabel(task.status, t)}>
            <span>{task.title}</span>
            <small>
              <StatusTag status={task.status} t={t} />
              {task.inherited ? <Tag tone="quiet">{t('badge.inherited')}</Tag> : null}
              {waitingOf.has(task.id) ? <Tag tone="quiet">{t('request.pending', { action: t(`action.${waitingOf.get(task.id).action}`) })}</Tag> : null}
              <FoldBadge folds={ownFolds} sizeTokens={task.sizeTokens} t={t} />
              <span className="taskline-task-id">{task.id}</span>
              {task.note ? <span className="taskline-task-note">{task.note}</span> : null}
            </small>
          </button>
          {nested ? <Progress small label={t('tree.progressOf', { title: task.title })} value={measure.progress} status={measure.status} parts={measure.parts} t={t} /> : null}
          {nested ? <span className="taskline-percent">{formatProgress(measure.progress)}%</span> : null}
        </div>
        {nested && expanded ? <ul>{rows(task.id)}</ul> : null}
      </li>
    )
  }
  const rows = (parent) => (childrenOf.get(parent) ?? []).map(rowOf)
  const rowsOf = (list) => list.map(rowOf)

  return (
    <section className="taskline-task-tree" aria-label={t('tree.label')}>
      <div className="taskline-overview" data-status={status}>
        <div className="taskline-overview-title">
          <strong>{t('overview.title')}</strong>
          <StatusTag status={status} t={t} />
        </div>
        <div className="taskline-overall">
          <Progress label={t('overview.title')} value={overall.progress} status={status} parts={overall.parts} t={t} />
          <strong>{formatProgress(overall.progress)}<span>%</span></strong>
        </div>
        <div className="taskline-task-stats">
          <span>{t('overview.tasks', { done: doneLeaves, total: overall.leaves })}{folds.length > 0 ? t('overview.folds', { count: folds.length }) : ''}</span>
          <span>{totals.tokens > 0 ? `${formatTokens(totals.tokens)} → ${formatTokens(totals.after)} tokens` : t('overview.noFolds')}</span>
        </div>
      </div>
      {timeline ? null : <p className="taskline-muted" role="note">{t('tree.timelineAbsent')}</p>}
      {filtering && allRoots.length === 0 ? (
        <div className="taskline-empty">
          <p>{t('tree.noMatch')}</p>
          <p className="taskline-muted">{t('tree.tryAnother')}</p>
        </div>
      ) : allRoots.length === 0 ? (
        <div className="taskline-empty">
          <p>{t('tree.empty')}</p>
          <p className="taskline-muted">{t('tree.emptyHint')}</p>
        </div>
      ) : inProgress.length === 0 && !filtering ? (
        <div className="taskline-empty">
          <p>{t('tree.noActive')}</p>
          <p className="taskline-muted">{t('tree.noActiveHint')}</p>
        </div>
      ) : null}
      {inProgress.length > 0 ? <ul className="taskline-tasks">{rowsOf(inProgress)}</ul> : null}
      {doneRoots.length > 0 ? (
        <StatusGroup title={t('tree.groupDone')} items={doneRoots} render={rowOf} tone="success" filtering={filtering} t={t} />
      ) : null}
      {retiredRoots.length > 0 ? (
        <StatusGroup title={t('tree.groupRetired')} items={retiredRoots} render={rowOf} tone="quiet" filtering={filtering} t={t} />
      ) : null}
    </section>
  )
}
