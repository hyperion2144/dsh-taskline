/** Settings written through the DSH settings service (configForms), mirroring the compress.* keys (ADR 0018). */
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { Button, Input, Switch } from '@deepseek-ai/dsh-client-ui-primitives'

import { SECTIONS, draftOf, opsOf } from './settings-fields.js'

/** The message of a failed save, whatever shape the settings service threw (errors and plain objects alike). */
function describeError(error) {
  if (error === undefined || error === null) return String(error)
  if (typeof error === 'string') return error
  const message = error.message ?? error.code
  if (typeof message === 'string' && message !== '') return message
  try {
    return JSON.stringify(error)
  } catch {
    return String(error)
  }
}

function Section({ title, children }) {
  return (
    <section className="taskline-settings-section">
      <h2>{title}</h2>
      <div className="taskline-config-controls">{children}</div>
    </section>
  )
}

function NumberField({ label, value, min, max, step, onChange, hint }) {
  return (
    <label className="taskline-setting">
      <span className="taskline-setting-label">{label}</span>
      <Input type="number" min={min} max={max} step={step} value={value} onChange={(event) => { onChange(event.target.value) }} />
      {hint ? <small className="taskline-muted taskline-setting-hint">{hint}</small> : null}
    </label>
  )
}

function SwitchControl({ checked, onChange, label }) {
  return (
    <div className="taskline-switch-control">
      <span className="taskline-setting-label">{label}</span>
      <div className="taskline-switch-row">
        <Switch checked={checked} onChange={onChange} label={label} />
      </div>
    </div>
  )
}

function ListField({ label, value, onChange, hint }) {
  return (
    <label className="taskline-setting">
      <span className="taskline-setting-label">{label}</span>
      <Input type="text" value={value} onChange={(event) => { onChange(event.target.value) }} />
      {hint ? <small className="taskline-muted taskline-setting-hint">{hint}</small> : null}
    </label>
  )
}
function SettingField({ field, draft, t, onChange }) {
  if (field.kind === 'note') return <small className="taskline-muted">{t(`settings.${field.key}`)}</small>
  const value = draft[field.key]
  if (field.kind === 'switch') return <SwitchControl label={t(`settings.${field.key}`)} checked={value} onChange={onChange} />
  if (field.kind === 'list') return <ListField label={t(`settings.${field.key}`)} value={value} onChange={onChange} hint={field.hint === undefined ? undefined : t(`settings.${field.hint}`)} />
  return <NumberField label={t(`settings.${field.key}`)} value={value} min={field.min} max={field.max} step={field.step} onChange={onChange} hint={field.hint === undefined ? undefined : t(`settings.${field.hint}`)} />
}
export function SettingsPanel({ settings, t }) {
  const subscribe = (callback) => (settings === undefined ? () => { } : settings.subscribe(callback))
  const getSnapshot = () => (settings === undefined ? undefined : settings.getSnapshot())
  const snapshot = useSyncExternalStore(subscribe, getSnapshot)
  const value = snapshot?.value ?? {}
  const [draft, setDraft] = useState(() => draftOf(value))
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const adopted = useRef(snapshot?.status === 'ready' ? snapshot.revision : undefined)
  // The first snapshot usually arrives after mount (the mirror is still
  // loading): adopt the accepted Host values once they land instead of
  // showing — and later saving — the fallbacks.
  useEffect(() => {
    if (snapshot?.status !== 'ready' || adopted.current === snapshot.revision) return
    adopted.current = snapshot.revision
    setDraft(draftOf(snapshot.value ?? {}))
  }, [snapshot?.status, snapshot?.revision])
  const set = (key) => (next) => setDraft((current) => ({ ...current, [key]: next }))

  const save = async () => {
    if (settings === undefined) { setMessage(t('settings.notWritable')); return }
    setBusy(true)
    try {
      // Only the fields whose value actually changed go into the write: a field the
      // settings service refuses no longer blocks the fields around it (review #80).
      const ops = opsOf(draft, snapshot?.value ?? {})
      const accepted = await settings.mutate(ops.map(({ path, value }) => ({ op: 'set', path, value })), snapshot?.revision)
      setMessage(accepted === false ? t('settings.saveRejected') : t('settings.saved'))
    } catch (error) {
      setMessage(t('settings.saveFailed', { reason: describeError(error) }))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dsh-taskline taskline-settings">
      <header className="taskline-page-header">
        <div className="taskline-page-title">
          <h2>{t('settings.title')}</h2>
          <small className="taskline-muted">{t('settings.hint')}</small>
        </div>
      </header>
      {SECTIONS.map((section) => (
        <Section key={section.id} title={t(`settings.${section.id}`)}>
          {section.fields.map((field) => (
            <SettingField key={field.key} field={field} draft={draft} t={t} onChange={set(field.key)} />
          ))}
        </Section>
      ))}
      <div className="taskline-save-actions">
        {message.length === 0 ? null : <span className={message === t('settings.saved') ? 'taskline-muted' : 'taskline-error'} role="status">{message}</span>}
        <Button variant="primary" size="sm" disabled={busy} onClick={save}>{t('settings.save')}</Button>
      </div>
    </div>
  )
}
