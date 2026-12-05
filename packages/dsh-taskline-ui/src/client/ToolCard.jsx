/**
 * Tool cards for task_tree / task_tasks / task_read / compress / recall, in the
 * timeline plugin's card shape: a disclosure row whose collapsed summary names
 * the tasks, and an expanded card listing what changed.
 */
import { Button, IconCheckOutlineRegular, IconChevronDownOutlineRegular, IconChevronRightOutlineRegular, IconClockOutlineRegular, IconCompactOutlineRegular, IconRightUpOutlineRegular, DisclosureRow, Tag } from '@deepseek-ai/dsh-client-ui-primitives'
import { useState } from 'react'

import { STATUS_TONE, formatTokens, statusLabel } from './format.js'

export const TOOL_NAMES = ['task_tree', 'task_tasks', 'task_read', 'compress', 'recall']

/** Card labels come from the `taskline` locale namespace. */
const label = (name, t) => t(`card.${name}`) ?? name

function parse(block) {
  const text = Array.isArray(block?.content)
    ? block.content.filter((part) => part?.type === 'text').map((part) => part.text).join('')
    : ''
  try {
    return JSON.parse(text)
  } catch {
    return undefined
  }
}

function argsOf(block) {
  // Providers replay tool calls with different argument field names.
  const raw = block?.args ?? block?.arguments ?? block?.input ?? block?.params ?? block?.parameters ?? {}
  if (typeof raw !== 'string') return raw ?? {}
  try {
    return JSON.parse(raw)
  } catch {
    return {}
  }
}

/**
 * What one task_tasks call did, verb first. The result is the primary source:
 * `applied` names the op each patch became (`create:t-9`, `close:t-4`) and `tasks`
 * carries the titles; args only refine a patch into 备注 / 改名.
 */
function describePatches(patches, result, t) {
  const patchesById = new Map()
  for (const patch of patches) {
    if (patch !== null && typeof patch === 'object' && patch.id !== undefined) patchesById.set(patch.id, patch)
  }
  const taskById = new Map((Array.isArray(result?.tasks) ? result.tasks : []).map((task) => [task.id, task]))
  const verbs = []
  // One name per task: a call often touches one task twice (close + note).
  const names = []
  const named = new Set()
  const push = (verb, name, key = name) => {
    verbs.push(verb)
    if (!named.has(key)) {
      named.add(key)
      names.push(name)
    }
  }
  const changes = Array.isArray(result?.changes) && result.changes.length > 0
    ? result.changes
    : Array.isArray(result?.applied) ? result.applied.map((entry) => { const [op, id] = String(entry).split(':'); return { op, id } }) : null
  if (changes !== null) {
    for (const change of changes) {
      const { op, id } = change
      const task = taskById.get(id)
      const patch = patchesById.get(id)
      const fields = Array.isArray(change.fields) ? change.fields : []
      if (op === 'create') push(t(task?.parentTaskId ? 'verb.createChild' : 'verb.create'), task?.title ?? patch?.title ?? id, id)
      else if (op === 'reopen') push(t('verb.reopen'), task?.title ?? id, id)
      else if (op === 'close') push(t(change.status === 'retired' || task?.status === 'retired' ? 'verb.retire' : 'verb.close'), task?.title ?? id, id)
      else if (fields.length === 1 && fields[0] === 'note') push(t('verb.note'), task?.title ?? id, id)
      else if (fields.includes('title') && !fields.includes('status') && !fields.includes('note')) push(t('verb.rename'), task?.title ?? id, id)
      else if (fields.includes('start')) push(t('verb.start'), task?.title ?? id, id)
      else if (fields.includes('status')) push(t(task?.status === 'paused' ? 'verb.pause' : task?.status === 'blocked' ? 'verb.block' : task?.status === 'active' ? 'verb.resume' : task?.status === 'pending' ? 'verb.unstart' : 'verb.update'), task?.title ?? id, id)
      else push(t('verb.update'), task?.title ?? id, id)
    }
  } else {
    // No applied list (pending or older result): read the patches themselves.
    for (const patch of patches) {
      if (patch === null || typeof patch !== 'object') continue
      const task = patch.id === undefined ? undefined : taskById.get(patch.id)
      if (patch.id === undefined && typeof patch.title === 'string') push(t(patch.parentTaskId ? 'verb.createChild' : 'verb.create'), patch.title)
      else if (patch.id !== undefined) {
        if (patch.status !== undefined) push(t(patch.status === 'active' ? 'verb.reopen' : (patch.status === 'retired' ? 'verb.retire' : `verb.${patch.status === 'done' ? 'close' : patch.status}`)), task?.title ?? patch.title ?? patch.id)
        else if (patch.note !== undefined) push(t('verb.note'), task?.title ?? patch.id)
        else if (typeof patch.title === 'string') push(t('verb.rename'), patch.title)
        else push(t('verb.update'), task?.title ?? patch.id)
      }
    }
  }
  if (verbs.length === 0 && taskById.size > 0 && applied === null) {
    // Nothing recognisable in args or applied: at least name the tasks the call returned.
    return { title: t('card.task_tasks'), names: [...taskById.values()].slice(0, 3).map((task) => task.title) }
  }
  if (verbs.length === 0) return null
  const unique = [...new Set(verbs)]
  const head = names[0] ?? ''
  // Count tasks, not changes.
  const suffix = names.length > 1 ? ` ${t('card.andMore', { count: names.length })}` : ''
  return {
    title: unique.length === 1 ? `${unique[0]}${head ? `${t('verb.colon')}${head}` : ''}` : unique.join(t('verb.separator')),
    names: names.filter(Boolean),
    suffix,
  }
}

/** The row title names the action; the summary names what it acted on. */
function describe(name, args, result, t) {
  if (name === 'task_tasks') {
    const described = describePatches(Array.isArray(args?.patches) ? args.patches : [], result, t)
    if (described === null) return { title: t('card.task_tasks'), summary: null }
    const listed = described.names.slice(0, 3).join(t('verb.separator'))
    return { title: described.title, summary: described.title.includes(t('verb.colon')) ? (described.names.length > 1 ? t('card.andMore', { count: described.names.length }) : '') : `${listed}${described.suffix ?? ''}` }
  }
  if (name === 'compress') {
    const folded = Array.isArray(result?.folded) ? result.folded : []
    const before = folded.reduce((total, entry) => total + (entry.tokens ?? 0), 0)
    const after = folded.reduce((total, entry) => total + (entry.afterTokens ?? 0), 0)
    const names = folded.map((entry) => entry.title).filter(Boolean)
    return {
      title: folded.length === 0 ? t('card.compress') : t('card.foldUnits', { count: folded.length }),
      summary: `${names.slice(0, 2).join('；') || (args?.units ?? []).map((entry) => entry?.unitId).join('；')} · ${formatTokens(before)} → ${formatTokens(after)} tokens`,
    }
  }
  if (name === 'recall') {
    return { title: result?.passages?.length > 1 ? t('card.recallPassages', { count: result.passages.length }) : t('card.recall'), summary: `${result?.unitId ?? args?.unitId ?? ''}${args?.query ? t('card.query', { query: args.query }) : ''}` }
  }
  if (name === 'task_read' || name === 'task_tree') {
    const units = Array.isArray(result?.units) ? result.units.length + (result.unitsOmitted ?? 0) + (Array.isArray(result?.refoldGroups) ? result.refoldGroups.length : 0) : 0
    return { title: label(name, t), summary: name === 'task_read' ? t('card.readSummary', { tasks: result?.tasks?.length ?? 0, units }) : t('card.tasksCount', { count: result?.tasks?.length ?? 0 }) }
  }
  return { title: label(name, t), summary: null }
}

/** Rows listed in the expanded card. */
function rows(name, result, t) {
  if (name === 'task_tasks' && Array.isArray(result?.tasks)) {
    return result.tasks.map((task) => ({ key: task.id, status: task.status, title: task.title, note: task.parentTaskId ? t('card.subtask', { id: task.id }) : task.id }))
  }
  if (name === 'compress' && Array.isArray(result?.folded)) {
    return result.folded.map((entry) => ({ key: entry.unitId, status: 'done', title: entry.title || entry.unitId, note: `${formatTokens(entry.tokens)} → ${formatTokens(entry.afterTokens)} tokens` }))
  }
  if (name === 'task_read' && Array.isArray(result?.units)) {
    return result.units.map((unit) => ({ key: unit.unitId, status: 'pending', title: unit.title || unit.unitId, note: `${unit.kind} · ${formatTokens(unit.tokens)} tokens · seq ${unit.fromSeq}–${unit.toSeq}` }))
  }
  if (name === 'task_tree' && Array.isArray(result?.tasks)) {
    return result.tasks.map((task) => ({ key: task.id, status: task.status, title: task.title, note: task.id }))
  }
  return []
}

function payloadText(block) {
  const text = Array.isArray(block?.content)
    ? block.content.filter((part) => part?.type === 'text').map((part) => part.text).join('\n')
    : ''
  return text.length > 0 ? text.slice(0, 2000) : JSON.stringify(block ?? {}, null, 2).slice(0, 2000)
}

/** Rows shown before the card asks whether to show the rest. */
export const CARD_ROWS = 10

function RowList({ rows: all, t }) {
  const [allShown, setAllShown] = useState(false)
  const rows = allShown ? all : all.slice(0, CARD_ROWS)
  const hidden = all.length - rows.length
  return (
    <>
      <ul className="taskline-card-tasks">
        {rows.map((row) => (
          <li key={row.key}>
            <div className="taskline-card-task" data-status={row.status} title={`${row.title}\n${statusLabel(row.status, t)}`}>
              <span className="taskline-card-status" aria-hidden="true">
                {row.status === 'done' ? <IconCheckOutlineRegular size={14} /> : row.status === 'active' ? <IconClockOutlineRegular size={14} /> : <span className="taskline-status-dot" />}
              </span>
              <span className="taskline-card-task-copy">
                <span>{row.title}</span>
                <span>{row.note}</span>
              </span>
              <span className="taskline-card-state">{statusLabel(row.status, t)}</span>
            </div>
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <button type="button" className="taskline-card-more" onClick={() => { setAllShown(true) }}>
          <IconChevronDownOutlineRegular size={14} />
          {t('card.showAll', { count: all.length })}
        </button>
      ) : null}
    </>
  )
}

export function ToolCard({ phase, block, useDisclosure, openTree, t }) {
  const { expanded, toggle } = useDisclosure()
  const name = block?.name ?? 'task'
  const pending = phase !== 'result'
  const failed = phase === 'result' && block.isError
  const result = pending || failed ? undefined : parse(block)
  const args = argsOf(block)
  const list = result === undefined ? [] : rows(name, result, t)
  // The task this call touched, for the open-tree button: the first changed task,
  // else the first task row (batch cards open on the first of the batch).
  const focusId = result?.changes?.find((change) => typeof change?.id === 'string')?.id
    ?? (name === 'task_tasks' || name === 'task_tree' || name === 'task_read' ? list[0]?.key : undefined)
  const described = pending ? { title: label(name, t), summary: t('card.pending') } : describe(name, args, result, t)
  const title = failed ? t('card.failed', { title: label(name, t) }) : described.title
  const icon = name === 'compress' ? <IconCompactOutlineRegular size={14} /> : name === 'recall' ? <IconRightUpOutlineRegular size={14} /> : <IconChevronRightOutlineRegular size={14} />
  return (
    <DisclosureRow
      className="taskline-tool-update"
      icon={icon}
      title={title}
      open={expanded}
      expandable={!pending}
      onToggle={toggle}
      running={pending}
      expandOnRowClick
      collapsedContent={described.summary === null || described.summary === undefined || described.summary === '' ? null : (
        <span className="taskline-tool-summary">
          <span className="taskline-tool-sep" aria-hidden="true">·</span>
          <span>{described.summary}</span>
        </span>
      )}
      headerAccessory={openTree === undefined || result === undefined ? null : (
        <Button size="sm" variant="ghost" className="taskline-card-open" aria-label={t('dock.open')} title={t('dock.open')} onClick={() => { openTree(focusId) }}>
          <IconRightUpOutlineRegular size={14} />
        </Button>
      )}
    >
      {result === undefined ? (
        <pre className={failed ? 'taskline-card-failure' : 'taskline-card-raw'}>{payloadText(block)}</pre>
      ) : (
        <section className="taskline-task-card" aria-label={title}>
          <header className="taskline-card-heading">
            <strong title={title}>
              {icon}
              <span>{title}</span>
              <Tag tone="neutral">{label(name, t)}</Tag>
            </strong>
            <Tag tone={name === 'compress' ? 'success' : name === 'recall' ? 'info' : 'neutral'}>
              {name === 'compress' ? t('card.units', { count: list.length }) : name === 'recall' ? t('card.appended', { count: result?.passages?.length ?? 0 }) : t('card.items', { count: list.length })}
            </Tag>
          </header>
          {list.length > 0 ? <RowList rows={list} t={t} /> : null}
          {Number.isFinite(result?.tasksOmitted) && result.tasksOmitted > 0 ? (
            <div className="taskline-card-meta"><span>{t('card.tasksOmitted', { count: result.tasksOmitted })}</span></div>
          ) : null}
          <details className="taskline-card-details">
            <summary className="taskline-muted">{t('card.raw')}</summary>
            <pre className="taskline-card-raw">{payloadText(block)}</pre>
          </details>
        </section>
      )}
    </DisclosureRow>
  )
}

export { STATUS_TONE }
