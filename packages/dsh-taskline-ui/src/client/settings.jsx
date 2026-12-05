/** Settings written through the DSH settings service (configForms), in the timeline plugin's settings layout. */
import { useState, useSyncExternalStore } from 'react'
import { Button, Input, Switch } from '@deepseek-ai/dsh-client-ui-primitives'

import { describeError } from './format.js'

function Section({ title, children }) {
  return (
    <section className="taskline-settings-section">
      <h2>{title}</h2>
      <div className="taskline-config-controls">{children}</div>
    </section>
  )
}

function NumberField({ label, value, min, max, step, onChange }) {
  return (
    <label className="taskline-setting">
      <span className="taskline-setting-label">{label}</span>
      <Input type="number" min={min} max={max} step={step} value={value} onChange={(event) => { onChange(event.target.value) }} />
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

export function SettingsPanel({ settings, t }) {
  const subscribe = (callback) => (settings === undefined ? () => { } : settings.subscribe(callback))
  const getSnapshot = () => (settings === undefined ? undefined : settings.getSnapshot())
  const snapshot = useSyncExternalStore(subscribe, getSnapshot)
  const value = snapshot?.value ?? {}
  const [softRatio, setSoftRatio] = useState(value.pressure?.softRatio ?? 0.6)
  const [hardRatio, setHardRatio] = useState(value.pressure?.hardRatio ?? 0.85)
  const [waitTurns, setWaitTurns] = useState(value.pressure?.nudgeWaitTurns ?? 3)
  const [autoFold, setAutoFold] = useState(value.pressure?.autoFold ?? true)
  const [maxChunk, setMaxChunk] = useState(value.fold?.maxChunkTokens ?? 30000)
  const [groupSize, setGroupSize] = useState(value.fold?.refoldGroupSize ?? 4)
  const [recallMax, setRecallMax] = useState(value.recall?.maxTokens ?? 8000)
  const [maxDepth, setMaxDepth] = useState(value.nesting?.maxDepth ?? 0)
  const [stateEnabled, setStateEnabled] = useState(value.state?.enabled ?? true)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (settings === undefined) { setMessage(t('settings.notWritable')); return }
    setBusy(true)
    try {
      const accepted = await settings.mutate([
        { op: 'set', path: ['pressure', 'softRatio'], value: Number(softRatio) },
        { op: 'set', path: ['pressure', 'hardRatio'], value: Number(hardRatio) },
        { op: 'set', path: ['pressure', 'nudgeWaitTurns'], value: Number(waitTurns) },
        { op: 'set', path: ['pressure', 'autoFold'], value: Boolean(autoFold) },
        { op: 'set', path: ['fold', 'maxChunkTokens'], value: Number(maxChunk) },
        { op: 'set', path: ['fold', 'refoldGroupSize'], value: Number(groupSize) },
        { op: 'set', path: ['recall', 'maxTokens'], value: Number(recallMax) },
        { op: 'set', path: ['nesting', 'maxDepth'], value: Number(maxDepth) },
        { op: 'set', path: ['state', 'enabled'], value: Boolean(stateEnabled) },
      ], snapshot?.revision)
      setMessage(accepted === false ? t('settings.saveFailed', { reason: `status=${String(snapshot?.status)} writable=${String(snapshot?.writable)}` }) : t('settings.saved'))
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
      <Section title={t('settings.pressure')}>
        <NumberField label={t('settings.soft')} value={softRatio} min={0.1} max={0.95} step={0.05} onChange={setSoftRatio} />
        <NumberField label={t('settings.hard')} value={hardRatio} min={0.2} max={1} step={0.05} onChange={setHardRatio} />
        <NumberField label={t('settings.wait')} value={waitTurns} min={1} max={20} step={1} onChange={setWaitTurns} />
        <SwitchControl label={t('settings.autoFold')} checked={autoFold} onChange={setAutoFold} />
      </Section>
      <Section title={t('settings.fold')}>
        <NumberField label={t('settings.maxChunk')} value={maxChunk} min={2000} max={200000} step={1000} onChange={setMaxChunk} />
        <NumberField label={t('settings.groupSize')} value={groupSize} min={2} max={10} step={1} onChange={setGroupSize} />
      </Section>
      <Section title={t('settings.recall')}>
        <NumberField label={t('settings.recallMax')} value={recallMax} min={500} max={50000} step={500} onChange={setRecallMax} />
      </Section>
      <Section title={t('settings.tasks')}>
        <NumberField label={t('settings.maxDepth')} value={maxDepth} min={0} max={5} step={1} onChange={setMaxDepth} />
        <SwitchControl label={t('settings.state')} checked={stateEnabled} onChange={setStateEnabled} />
      </Section>
      <div className="taskline-save-actions">
        {message.length === 0 ? null : <span className={message === t('settings.saved') ? 'taskline-muted' : 'taskline-error'} role="status">{message}</span>}
        <Button variant="primary" size="sm" disabled={busy} onClick={save}>{t('settings.save')}</Button>
      </div>
    </div>
  )
}
