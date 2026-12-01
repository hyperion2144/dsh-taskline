/** Fold and recall records: folds grouped by the task they belong to, one line each; recalls as report rows. */
import { useState } from 'react'
import { Button, DisclosureRow, IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, Tag } from '@deepseek-ai/dsh-client-ui-primitives'

import { foldTotals, formatTokens, kindLabel } from './format.js'

/** Records revealed per click of 显示更多. */
const GROUP_ROWS = 10

function FoldRow({ fold, taskTitle, titleOf, t }) {
  const [open, setOpen] = useState(false)
  const units = Array.isArray(fold.units) && fold.units.length > 1 ? fold.units : null
  const title = units !== null
    ? t('folds.unitsCount', { count: units.length })
    : fold.taskId === null ? fold.title || kindLabel(fold.kind, t) : (fold.title || taskTitle || kindLabel(fold.kind, t))
  const hint = t('folds.hint', { kind: kindLabel(fold.kind, t), from: fold.fromSeq, to: fold.toSeq, by: fold.by === 'model' ? t('folds.modelSummary') : t('folds.engineSummary') })
  return (
    <li className="taskline-annotation taskline-annotation-compact" data-kind={fold.kind}>
      <button type="button" className="taskline-report-link" title={hint} aria-expanded={open ? 'true' : undefined} onClick={() => { setOpen((value) => !value) }}>
        <strong title={title}>{title}</strong>
        <Tag tone={fold.by === 'model' ? 'info' : 'quiet'}>{fold.by === 'model' ? t('folds.model') : t('folds.engine')}</Tag>
        <span className="taskline-fold-badge">{formatTokens(fold.tokens)} → {formatTokens(fold.afterTokens)}</span>
      </button>
      {open ? (
        <div className="taskline-fold-body">
          <div className="taskline-report-meta">{hint}</div>
          {units !== null ? (
            <ul className="taskline-annotation-list taskline-units">
              {units.slice(0, 10).map((unit) => (
                <li key={unit.id} className="taskline-report-link taskline-unit-row">
                  <span className="taskline-level-dot" aria-hidden="true" />
                  <strong>{unit.title || (unit.taskId ? titleOf.get(unit.taskId) : null) || kindLabel(unit.kind, t)}</strong>
                  <span className="taskline-muted">{unit.id} · seq {unit.fromSeq}–{unit.toSeq}</span>
                </li>
              ))}
            </ul>
          ) : null}
          {units !== null && units.length > 10 ? <div className="taskline-report-meta">{t('folds.moreUnits', { count: units.length - 10 })}</div> : null}
          <div className="taskline-fold-summary">{fold.summary || t('folds.noSummary')}</div>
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

function FoldGroup({ name, folds, titleOf, filtering, t }) {
  const [open, setOpen] = useState(false)
  const [limit, setLimit] = useState(GROUP_ROWS)
  const expanded = open || filtering
  const totals = foldTotals(folds)
  const meta = t('folds.groupMeta', { count: folds.length, before: formatTokens(totals.tokens), after: formatTokens(totals.after) })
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
          {folds.slice(0, limit).map((fold, index) => <FoldRow key={`fold-${index}`} fold={fold} titleOf={titleOf} taskTitle={fold.taskId === null ? undefined : titleOf.get(fold.taskId)} t={t} />)}
          <More remaining={folds.length - limit} onMore={() => { setLimit((value) => value + GROUP_ROWS) }} t={t} />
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

export function Folds({ folds: allFolds, recalls: allRecalls, tasks, query = '', t }) {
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
  const folds = filtering ? allFolds.filter(foldMatches) : allFolds
  const recalls = filtering ? allRecalls.filter(recallMatches) : allRecalls
  if (folds.length === 0 && recalls.length === 0) {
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
  const groups = new Map()
  for (const fold of folds) {
    const key = fold.taskId ?? null
    if (!groups.has(key)) groups.set(key, [])
    groups.get(key).push(fold)
  }
  const totals = foldTotals(folds)
  // Recalls group by the task their unit belonged to, newest first.
  const recallGroups = new Map()
  for (const recall of recalls) {
    const key = taskOfUnit(recall.unitId)
    if (!recallGroups.has(key)) recallGroups.set(key, [])
    recallGroups.get(key).push(recall)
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
            <span>{formatTokens(totals.tokens)} → {formatTokens(totals.after)} tokens</span>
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
      {folds.length > 0 ? (
        <>
          <h3 className="taskline-heading">{t('folds.heading')}</h3>
          {[...groups.entries()].map(([taskId, list]) => (
            <FoldGroup key={taskId ?? 'gap'} name={taskId === null ? t('folds.unattributed') : (titleOf.get(taskId) ?? taskId)} folds={list} titleOf={titleOf} filtering={filtering} t={t} />
          ))}
        </>
      ) : null}
    </section>
  )
}
