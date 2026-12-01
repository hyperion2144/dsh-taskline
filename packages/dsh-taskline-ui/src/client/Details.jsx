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
} from '@deepseek-ai/dsh-client-ui-primitives'

import { StatusTag, describeError, foldTotals, formatTokens, isOpen, statusLabel } from './format.js'

const ACTIONS = {
  start: { icon: <IconPlayOutlineRegular size={16} /> },
  done: { icon: <IconCheckOutlineRegular size={16} /> },
  pause: { icon: <IconPauseOutlineRegular size={16} /> },
  resume: { icon: <IconPlayOutlineRegular size={16} /> },
  blocked: { icon: <IconWarningOutlineRegular size={16} /> },
  retire: { icon: <IconStopFillRegular size={16} />, danger: true },
  reopen: { icon: <IconPlayOutlineRegular size={16} /> },
}

export function Details({ task, folds, request, onBack, onError, t }) {
  const [note, setNote] = useState(task.note ?? '')
  const [busy, setBusy] = useState(false)
  const open = isOpen(task.status)
  const ownFolds = folds.filter((fold) => fold.taskId === task.id)
  const totals = foldTotals(ownFolds)
  // An action names a status; the wire takes statuses, not action ids.
  const statusOf = { start: 'active', done: 'done', pause: 'paused', resume: 'active', blocked: 'blocked', retire: 'retired', reopen: 'active' }
  const act = async (action) => {
    const status = statusOf[action]
    setBusy(true)
    try {
      const response = await request('patch', { patches: [{ id: task.id, status }] })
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
      <Button key={status} variant="outline" size="sm" className="taskline-task-action" data-action={status} data-danger={spec.danger ? 'true' : undefined} disabled={busy} onClick={() => { act(status) }}>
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
      </header>
      <div className="taskline-detail-scroll">
        <dl className="taskline-task-metrics">
          <div><dt>{t('detail.status')}</dt><dd>{statusLabel(task.status, t)}{task.inherited ? t('detail.inherited') : ''}</dd></div>
          <div><dt>{t('detail.range')}</dt><dd>{(task.segments ?? [{ startSeq: task.startSeq, endSeq: task.endSeq }]).map((segment, index) => <span key={`${segment.startSeq}-${index}`}>{index > 0 ? '; ' : ''}{segment.endSeq === null ? t('detail.rangeOpen', { start: segment.startSeq }) : t('detail.rangeClosed', { start: segment.startSeq, end: segment.endSeq })}</span>)}</dd></div>
          <div><dt>{t('detail.folds')}</dt><dd>{ownFolds.length === 0 ? t('detail.foldsNone') : t('detail.foldsCount', { count: ownFolds.length, before: formatTokens(totals.tokens), after: formatTokens(totals.after) })}</dd></div>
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
            {task.status === 'pending' ? button('start') : null}
            {open && task.status !== 'pending' ? button('done') : null}
            {open && task.status !== 'pending' ? button(task.status === 'paused' ? 'resume' : 'pause') : null}
            {open && task.status !== 'pending' ? button('blocked') : null}
            {open ? button('retire') : null}
            {open ? null : button('reopen')}
          </div>
        </div>
        {ownFolds.length > 0 ? (
          <div className="taskline-annotations">
            <h3>{t('detail.foldSummaries')}</h3>
            <ul className="taskline-annotation-list">
              {ownFolds.map((fold, index) => (
                <li key={`${fold.unitId}-${index}`} className="taskline-annotation">
                  <div className="taskline-annotation-heading">
                    <strong>{fold.title}</strong>
                    <span className="taskline-fold-badge">{formatTokens(fold.tokens)} → {formatTokens(fold.afterTokens)}</span>
                    <time>{fold.by === 'model' ? t('detail.byModel') : t('detail.byEngine')} · seq {fold.fromSeq}–{fold.toSeq}</time>
                  </div>
                  {fold.summary ? <div className="taskline-annotation-body">{fold.summary}</div> : null}
                </li>
              ))}
            </ul>
          </div>
        ) : null}
      </div>
    </div>
  )
}
