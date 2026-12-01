/** Task detail page: back header, metrics, note editor, actions, fold summaries. */
import { useState } from 'react'
import {
  Button,
  IconCheckOutlineRegular,
  IconChevronLeftOutlineRegular,
  IconPauseOutlineRegular,
  IconPlayOutlineRegular,
  IconStopFillRegular,
  IconWarningOutlineRegular,
  Tag,
} from '@deepseek-ai/dsh-client-ui-primitives'

import { StatusTag, describeError, foldUnitsOf, formatTokens, isOpen, statusLabel, unitSizes, unitTotals } from './format.js'

const ACTIONS = {
  start: { icon: <IconPlayOutlineRegular size={16} /> },
  done: { icon: <IconCheckOutlineRegular size={16} /> },
  pause: { icon: <IconPauseOutlineRegular size={16} /> },
  resume: { icon: <IconPlayOutlineRegular size={16} /> },
  blocked: { icon: <IconWarningOutlineRegular size={16} /> },
  retire: { icon: <IconStopFillRegular size={16} />, danger: true },
  reopen: { icon: <IconPlayOutlineRegular size={16} /> },
}

// Before stateVersion 11 the wire did not say what can be asked of a task; the
// same rule as the host's, for a view that old.
function fallbackActions(status) {
  const open = isOpen(status)
  return ['start', 'done', 'pause', 'resume', 'blocked', 'retire', 'reopen'].filter((action) => {
    if (action === 'start') return status === 'pending'
    if (action === 'resume') return status === 'paused' || status === 'blocked'
    if (action === 'reopen') return !open
    if (action === 'pause') return open && status !== 'paused'
    if (action === 'blocked') return open && status !== 'blocked'
    return open
  })
}

export function Details({ task, folds, requests = [], request, requestTask, onBack, onError, t }) {
  const [note, setNote] = useState(task.note ?? '')
  const [busy, setBusy] = useState(false)
  // Every status button is a request the model applies at its next safe checkpoint
  // (ADR 0011), the way Timeline's task controls read: the buttons wait for it
  // instead of asking again. Only the note is written directly.
  const waiting = requests.find((entry) => entry.id === task.id && entry.outcome === 'pending')
  // This task's own units of every fold that covered it: a batch over several
  // tasks shows here as this task's part only.
  const ownFolds = foldUnitsOf(folds, task.id)
  const totals = unitTotals(ownFolds)
  const act = async (action) => {
    setBusy(true)
    try {
      const response = await (requestTask ?? ((payload) => request('request', payload)))({ action, id: task.id })
      if (response?.ok === false) onError(describeError(response?.error) || t('detail.operationFailed'))
    } catch (error) {
      onError(describeError(error))
    } finally {
      setBusy(false)
    }
  }
  const saveNote = async () => {
    setBusy(true)
    try {
      const response = await request('patch', { patches: [{ id: task.id, note }] })
      if (response?.ok === false) onError(describeError(response?.error) || t('detail.saveFailed'))
    } catch (error) {
      onError(describeError(error))
    } finally {
      setBusy(false)
    }
  }
  const button = (status) => {
    const spec = ACTIONS[status]
    return (
      <Button key={status} variant="outline" size="sm" className="taskline-task-action" data-action={status} data-danger={spec.danger ? 'true' : undefined} disabled={busy || waiting !== undefined} onClick={() => { act(status) }}>
        {spec.icon}
        <span>{t(`action.${status}`)}</span>
      </Button>
    )
  }
  return (
    <div className="taskline-detail-page">
      <header className="taskline-detail-header">
        <Button variant="ghost" size="sm" className="taskline-icon-button" aria-label={t('detail.back')} title={t('detail.back')} data-detail-back onClick={onBack}>
          <IconChevronLeftOutlineRegular size={18} />
        </Button>
        <h2>{task.title}</h2>
        <StatusTag status={task.status} t={t} />
        {task.distilledInto ? <span className="taskline-muted"> · {t('detail.distilledInto', { unit: task.distilledInto })}</span> : null}
        {Array.isArray(task.splitInto) && task.splitInto.length > 0 ? <span className="taskline-muted"> · {t('detail.splitInto', { count: task.splitInto.length })}</span> : null}
      </header>
      <div className="taskline-detail-scroll">
        <dl className="taskline-task-metrics">
          <div><dt>{t('detail.status')}</dt><dd>{statusLabel(task.status, t)}{task.inherited ? t('detail.inherited') : ''}</dd></div>
          <div><dt>{t('detail.range')}</dt><dd>{(task.segments ?? [{ startSeq: task.startSeq, endSeq: task.endSeq }]).map((segment, index) => <span key={`${segment.startSeq}-${index}`}>{index > 0 ? '; ' : ''}{segment.endSeq === null ? t('detail.rangeOpen', { start: segment.startSeq }) : t('detail.rangeClosed', { start: segment.startSeq, end: segment.endSeq })}</span>)}</dd></div>
          <div><dt>{t('detail.folds')}</dt><dd>{ownFolds.length === 0 ? t('detail.foldsNone') : totals.tokens === null || totals.after === null ? t('detail.foldsCountPlain', { count: ownFolds.length }) : t('detail.foldsCount', { count: ownFolds.length, before: formatTokens(totals.tokens), after: formatTokens(totals.after) })}</dd></div>
          {Array.isArray(task.done) ? <div><dt>{t('detail.segments')}</dt><dd>{task.done[0]} / {task.done[1]}</dd></div> : null}
        </dl>
        <div className="taskline-annotation-editor">
          <label>
            {t('detail.note')}
            <textarea value={note} placeholder={t('detail.notePlaceholder')} onChange={(event) => { setNote(event.target.value) }} />
          </label>
          <div>
            <Button variant="outline" size="sm" disabled={busy} onClick={saveNote}>{t('detail.saveNote')}</Button>
          </div>
        </div>
        <div className="taskline-task-controls">
          <div className="taskline-task-grid">
            {/* The buttons follow the same rule as the host (review #74): a paused or
                blocked task offers continue, not pause; a blocked task does not offer
                blocked again. */}
            {['start', 'done', 'pause', 'resume', 'blocked', 'retire', 'reopen']
              .filter((action) => (task.requestable ?? fallbackActions(task.status)).includes(action))
              .map((action) => button(action))}
          </div>
          {waiting !== undefined ? (
            <p className="taskline-muted taskline-request-hint" role="status">
              {waiting.delivery === 'unknown' ? t('request.deliveryUnknown', { action: t(`action.${waiting.action}`) }) : t('request.pending', { action: t(`action.${waiting.action}`) })}
              <span className="taskline-request-hint-detail">{t('request.hint')}</span>
            </p>
          ) : null}
        </div>
        {ownFolds.length > 0 ? (
          <div className="taskline-annotations">
            <h3>{t('detail.foldSummaries')}</h3>
            <ul className="taskline-annotation-list">
              {ownFolds.map(({ fold, unit }, index) => {
                const size = unitSizes(fold, unit)
                return (
                  <li key={`${unit.id ?? unit.unitId}-${index}`} className="taskline-annotation">
                    <div className="taskline-annotation-heading">
                      <strong>{unit.title || task.title}</strong>
                      {size === null ? null : <span className="taskline-fold-badge">{formatTokens(size.tokens)} → {formatTokens(size.after)}</span>}
                      {unit.discarded === true ? <Tag tone="quiet">{t('folds.discarded')}</Tag> : null}
                      <time>{(unit.by ?? fold.by) === 'model' ? t('detail.byModel') : t('detail.byEngine')} · seq {unit.fromSeq}–{unit.toSeq}</time>
                    </div>
                    {unit.summary ? <div className="taskline-annotation-body">{unit.summary}</div> : null}
                  </li>
                )
              })}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  )
}
