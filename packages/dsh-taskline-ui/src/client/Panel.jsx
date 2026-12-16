/**
 * Right panel in the timeline plugin's shape: header, underline tabs, a tasks
 * page (overview + tree, or a task detail page) and a folds page.
 */
import { Component, useEffect, useRef, useState } from 'react'

import { Details } from './Details.jsx'
import { IconSearchOutlineRegular, Input } from '@deepseek-ai/dsh-client-ui-primitives'
import { Folds } from './Folds.jsx'
import { subscribeSelection, takeSelection } from './selection.js'
import { describeError } from './format.js'
import { TaskTree } from './TaskTree.jsx'

const TABS = ['tasks', 'folds']
/** A render error in one page shows in place instead of blanking the whole sidebar. */
class Boundary extends Component {
  state = { error: null }
  static getDerivedStateFromError(error) {
    return { error }
  }
  componentDidUpdate(previous) {
    // Switching tab, task or filter gives the page a fresh start.
    if (previous.resetKey !== this.props.resetKey && this.state.error !== null) this.setState({ error: null })
  }
  render() {
    if (this.state.error !== null) {
      return <p className="taskline-error" role="alert">{this.props.t('panel.renderError', { error: describeError(this.state.error) })}</p>
    }
    return this.props.children
  }
}

export function Panel({ useProjection, request, requestTask, sessionId, t }) {
  // A tool card's 「打开任务树」 names the task it touched: focus it (the detail
  // page) as soon as the panel mounts, and again for later requests.
  const [requested, setRequested] = useState(() => takeSelection(sessionId) ?? null)
  const [tab, setTab] = useState('tasks')
  const [selectedId, setSelectedId] = useState(null)
  const [error, setError] = useState('')
  // One filter for both tabs: titles of tasks, fold units and recalls.
  const [query, setQuery] = useState('')
  // The Timeline service probe from the mount read (degraded-mode banner).
  const [timeline, setTimeline] = useState(true)
  const view = useProjection('taskline')
  // Opening the panel is a read: it also lets the host mark a forked session's
  // inherited tasks before its first turn.
  // The slot may hand over a fresh `request` function on every render; the read
  // must run once per mount, not once per render (a read per render loops).
  const requestRef = useRef(request)
  requestRef.current = request
  useEffect(() => {
    requestRef.current('read', {}).catch(() => { })
  }, [])
  useEffect(() => {
    // One degraded-mode probe per mount: the read's answer tells whether the
    // Timeline service is up (RPC failure keeps the quiet default).
    requestRef.current('read', {}).then((response) => {
      if (response?.ok === true) setTimeline(response.value?.timeline !== false)
    }).catch(() => { })
  }, [])
  useEffect(() => {
    if (sessionId === undefined) return
    return subscribeSelection(sessionId, (taskId) => { setTab('tasks'); setSelectedId(taskId); setError('') })
  }, [sessionId])
  useEffect(() => {
    if (requested === null) return
    setTab('tasks')
    setSelectedId(requested)
    setRequested(null)
  }, [requested])
  if (view === null || view === undefined || !Array.isArray(view.tasks)) {
    return <div className="dsh-taskline"><div className="taskline-empty">{t('panel.unavailable')}</div></div>
  }
  if (view.error !== null && view.error !== undefined) {
    return (
      <div className="dsh-taskline">
        <header className="taskline-panel-header"><span><strong>{t('panel.title')}</strong></span></header>
        <p className="taskline-error" role="alert">{t('panel.recordError', { error: view.error })}</p>
      </div>
    )
  }
  const tasks = view.tasks
  const folds = view.folds ?? []
  const recalls = view.recalls ?? []
  const prunes = view.prunes ?? []
  const requests = view.requests ?? []
  const ledger = view.ledger ?? null
  const selected = selectedId === null ? null : tasks.find((task) => task.id === selectedId) ?? null
  const detail = tab === 'tasks' && selected !== null
  const onKey = (event) => {
    const index = TABS.indexOf(tab)
    const next = event.key === 'Home' ? TABS[0] : event.key === 'End' ? TABS[1] : event.key === 'ArrowRight' || event.key === 'ArrowLeft' ? TABS[(index + (event.key === 'ArrowRight' ? 1 : TABS.length - 1)) % TABS.length] : undefined
    if (next === undefined) return
    event.preventDefault()
    setTab(next)
    event.currentTarget.parentElement?.querySelector(`[data-tab="${next}"]`)?.focus()
  }
  return (
    <div className="dsh-taskline" data-detail={detail ? 'task' : undefined}>
      <header className="taskline-panel-header">
        <span>
          <strong>{t('panel.title')}</strong>
          <small>{t('panel.guide')}</small>
        </span>
      </header>
      <div className="taskline-tabs" role="tablist" aria-label={t('panel.title')}>
        <button type="button" role="tab" data-tab="tasks" aria-selected={tab === 'tasks'} onClick={() => { setTab('tasks') }} onKeyDown={onKey}>{t('tab.tasks')}</button>
        <button type="button" role="tab" data-tab="folds" aria-selected={tab === 'folds'} onClick={() => { setTab('folds') }} onKeyDown={onKey}>
          {t('tab.folds')}
          <span className="taskline-tab-count" aria-hidden="true">{folds.length}</span>
        </button>
      </div>
      {error.length > 0 ? <p className="taskline-error" role="alert">{error}</p> : null}
      {(view.issues ?? []).length > 0 ? (
        <details className="taskline-notice taskline-issues">
          <summary>{t('panel.issues', { count: (view.issues ?? []).length })}</summary>
          <ul className="taskline-details">
            {(view.issues ?? []).map((issue, index) => <li key={`${issue.op}-${index}`}>{issue.op}{issue.id ? ` ${issue.id}` : ''}：{issue.message}</li>)}
          </ul>
        </details>
      ) : null}
      {detail ? null : (
        <Input
          className="taskline-search"
          icon={<IconSearchOutlineRegular size={16} />}
          type="search"
          placeholder={tab === 'folds' ? t('search.folds') : t('search.tasks')}
          aria-label={t('search.label')}
          value={query}
          onChange={(event) => { setQuery(event.target.value) }}
        />
      )}
      <Boundary t={t} resetKey={`${tab}-${selectedId ?? ''}-${query}`}>
          {tab === 'folds' ? (
          <Folds folds={folds} recalls={recalls} prunes={prunes} tasks={tasks} ledger={ledger} query={query} t={t} />
          ) : detail ? (
            <Details key={`detail-${selected.id}`} task={selected} folds={folds} requests={requests} request={request} requestTask={requestTask} onBack={() => { setSelectedId(null); setError('') }} onError={setError} t={t} />
          ) : (
              <TaskTree tasks={tasks} folds={folds} requests={requests} selectedId={selectedId} onSelect={setSelectedId} query={query} timeline={timeline} t={t} />
          )}
        </Boundary>
    </div>
  )
}
