/** Settings written through the DSH settings service (configForms), mirroring the compress.* keys (ADR 0018). */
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

const listValue = (entries) => (entries ?? []).map(String).join(', ')
const listEntries = (text) => text.split(',').map((entry) => entry.trim()).filter((entry) => entry.length > 0)
const num = (value) => Number(value)

export function SettingsPanel({ settings, t }) {
  const subscribe = (callback) => (settings === undefined ? () => { } : settings.subscribe(callback))
  const getSnapshot = () => (settings === undefined ? undefined : settings.getSnapshot())
  const snapshot = useSyncExternalStore(subscribe, getSnapshot)
  const value = snapshot?.value ?? {}
  const c = value.compress ?? {}
  // Triggers
  const [band, setBand] = useState(c.maxContextLimit ?? 0.75)
  // The escalation band derives from the pressure band (bili #8153: maxContextLimit − 0.05); no setting of its own.
  const [emergency, setEmergency] = useState(c.emergencyThresholdPercent ?? 0.95)
  const [growth, setGrowth] = useState(c.nudgeGrowthTokens ?? 50000)
  const [minBenefit, setMinBenefit] = useState(c.minPressureBenefitTokens ?? 0)
  const [guard, setGuard] = useState(c.requireUsageSampleForPressure ?? true)
  const [guardRounds, setGuardRounds] = useState(c.maxEstimateHoldRounds ?? 2)
  // Tiers
  const [tiers, setTiers] = useState(c.tiers ?? true)
  const [t1, setT1] = useState(c.tierNudgeTokens?.t1 ?? 0)
  const [t2, setT2] = useState(c.tierNudgeTokens?.t2 ?? 0)
  const [t3, setT3] = useState(c.tierNudgeTokens?.t3 ?? 0)
  const [tier2Trigger, setTier2Trigger] = useState(c.tier2Trigger ?? 1000)
  const [tier3Trigger, setTier3Trigger] = useState(c.tier3Trigger ?? 2000)
  // Protection
  const [preserveMsg, setPreserveMsg] = useState(c.preserveRecentMessages ?? 3)
  const [preserveTokens, setPreserveTokens] = useState(c.preserveRecentTokens ?? 5000)
  const [protectedTools, setProtectedTools] = useState(listValue(c.protectedTools))
  const [latestTools, setLatestTools] = useState(listValue(c.protectedLatestTools))
  const [patterns, setPatterns] = useState(listValue(c.protectedUserPatterns))
  const [neverPreserve, setNeverPreserve] = useState(listValue(c.neverPreserveRecentTools ?? ['recall', 'read', 'bash']))
  // Validation
  const [minChars, setMinChars] = useState(c.minCompressRangeChars ?? 5000)
  const [minSummary, setMinSummary] = useState(c.minSummaryLength ?? 50)
  const [maxSummary, setMaxSummary] = useState(c.maxSummaryLength ?? 20000)
  const [hardRatio, setHardRatio] = useState(c.hardRatio ?? 0.85)
  // Tool results
  const [ccrOn, setCcrOn] = useState(c.ccr?.enabled ?? true)
  const [ccrMin, setCcrMin] = useState(c.ccr?.minToolTokens ?? 4000)
  const [ccrHead, setCcrHead] = useState(c.ccr?.maxHeadChars ?? 96)
  const [ccrInline, setCcrInline] = useState(c.ccr?.retrieveInlineTokens ?? 4000)
  const [absorbOn, setAbsorbOn] = useState(c.absorb?.enabled ?? false)
  const [absorbMin, setAbsorbMin] = useState(c.absorb?.minToolTokens ?? 4000)
  const [absorbPct, setAbsorbPct] = useState(c.absorb?.contextThresholdPct ?? 0)
  // Model-facing
  const [modelDecided, setModelDecided] = useState(c.nudgeModelDecided ?? false)
  const [decisionTokens, setDecisionTokens] = useState(c.nudgeDecisionMaxTokens ?? 200)
  const [requireNudge, setRequireNudge] = useState(c.requireNudge ?? false)
  const [tail, setTail] = useState(c.postComPressTail ?? false)
  const [blockOps, setBlockOps] = useState(c.blockOps ?? false)
  // Retained taskline keys
  const [maxUnitChars, setMaxUnitChars] = useState(value.fold?.maxUnitChars ?? 40000)
  const [maxBatch, setMaxBatch] = useState(value.fold?.maxBatchTokens ?? 100000)
  const [fillsGaps, setFillsGaps] = useState(value.fold?.engineFillsGaps ?? false)
  const [recallMax, setRecallMax] = useState(value.recall?.maxTokens ?? 8000)
  const [maxDepth, setMaxDepth] = useState(value.nesting?.maxDepth ?? 1)
  const [everyTurn, setEveryTurn] = useState(value.state?.everyTurn ?? false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  const save = async () => {
    if (settings === undefined) { setMessage(t('settings.notWritable')); return }
    setBusy(true)
    try {
      // Only the paths whose value actually changed go into the write: a field the
      // settings service refuses (a non-volatile one, however unlikely after the
      // schema fix) no longer blocks the fields around it (review #80).
      const current = snapshot?.value ?? {}
      const read = (path) => path.reduce((node, key) => (node === null || node === undefined ? undefined : node[key]), current)
      const same = (a, b) => (Array.isArray(a) || Array.isArray(b) ? JSON.stringify(a ?? []) === JSON.stringify(b ?? []) : a === b)
      const desired = [
        { path: ['compress', 'maxContextLimit'], value: num(band) },
        { path: ['compress', 'emergencyThresholdPercent'], value: num(emergency) },
        { path: ['compress', 'nudgeGrowthTokens'], value: num(growth) },
        { path: ['compress', 'minPressureBenefitTokens'], value: num(minBenefit) },
        { path: ['compress', 'requireUsageSampleForPressure'], value: Boolean(guard) },
        { path: ['compress', 'maxEstimateHoldRounds'], value: num(guardRounds) },
        { path: ['compress', 'tiers'], value: Boolean(tiers) },
        { path: ['compress', 'tierNudgeTokens', 't1'], value: num(t1) },
        { path: ['compress', 'tierNudgeTokens', 't2'], value: num(t2) },
        { path: ['compress', 'tierNudgeTokens', 't3'], value: num(t3) },
        { path: ['compress', 'tier2Trigger'], value: num(tier2Trigger) },
        { path: ['compress', 'tier3Trigger'], value: num(tier3Trigger) },
        { path: ['compress', 'preserveRecentMessages'], value: num(preserveMsg) },
        { path: ['compress', 'preserveRecentTokens'], value: num(preserveTokens) },
        { path: ['compress', 'protectedTools'], value: listEntries(protectedTools) },
        { path: ['compress', 'protectedLatestTools'], value: listEntries(latestTools) },
        { path: ['compress', 'protectedUserPatterns'], value: listEntries(patterns) },
        { path: ['compress', 'neverPreserveRecentTools'], value: listEntries(neverPreserve) },
        { path: ['compress', 'minCompressRangeChars'], value: num(minChars) },
        { path: ['compress', 'minSummaryLength'], value: num(minSummary) },
        { path: ['compress', 'maxSummaryLength'], value: num(maxSummary) },
        { path: ['compress', 'hardRatio'], value: num(hardRatio) },
        { path: ['compress', 'ccr', 'enabled'], value: Boolean(ccrOn) },
        { path: ['compress', 'ccr', 'minToolTokens'], value: num(ccrMin) },
        { path: ['compress', 'ccr', 'maxHeadChars'], value: num(ccrHead) },
        { path: ['compress', 'ccr', 'retrieveInlineTokens'], value: num(ccrInline) },
        { path: ['compress', 'absorb', 'enabled'], value: Boolean(absorbOn) },
        { path: ['compress', 'absorb', 'minToolTokens'], value: num(absorbMin) },
        { path: ['compress', 'absorb', 'contextThresholdPct'], value: num(absorbPct) },
        { path: ['compress', 'nudgeModelDecided'], value: Boolean(modelDecided) },
        { path: ['compress', 'nudgeDecisionMaxTokens'], value: num(decisionTokens) },
        { path: ['compress', 'requireNudge'], value: Boolean(requireNudge) },
        { path: ['compress', 'postComPressTail'], value: Boolean(tail) },
        { path: ['compress', 'blockOps'], value: Boolean(blockOps) },
        { path: ['fold', 'maxUnitChars'], value: num(maxUnitChars) },
        { path: ['fold', 'maxBatchTokens'], value: num(maxBatch) },
        { path: ['fold', 'engineFillsGaps'], value: Boolean(fillsGaps) },
        { path: ['recall', 'maxTokens'], value: num(recallMax) },
        { path: ['nesting', 'maxDepth'], value: num(maxDepth) },
        { path: ['state', 'everyTurn'], value: Boolean(everyTurn) },
      ]
      const ops = desired.filter(({ path, value }) => !same(read(path), value))
      if (ops.length === 0) { setMessage(t('settings.saved')); return }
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
      <Section title={t('settings.triggers')}>
        <NumberField label={t('settings.band')} value={band} min={0.2} max={1} step={0.05} onChange={setBand} />
        <small className="taskline-muted">{t('settings.escalationDerived')}</small>
        <NumberField label={t('settings.emergency')} value={emergency} min={0.2} max={1} step={0.05} onChange={setEmergency} />
        <NumberField label={t('settings.growth')} value={growth} min={0} max={1000000} step={5000} onChange={setGrowth} hint={t('settings.growthHint')} />
        <NumberField label={t('settings.minBenefit')} value={minBenefit} min={0} max={100000} step={1000} onChange={setMinBenefit} hint={t('settings.minBenefitHint')} />
        <SwitchControl label={t('settings.guard')} checked={guard} onChange={setGuard} />
        <NumberField label={t('settings.guardRounds')} value={guardRounds} min={0} max={10} step={1} onChange={setGuardRounds} />
      </Section>
      <Section title={t('settings.tiers')}>
        <SwitchControl label={t('settings.tiersOn')} checked={tiers} onChange={setTiers} />
        <NumberField label={t('settings.t1')} value={t1} min={0} max={1000000} step={5000} onChange={setT1} hint={t('settings.tierHint')} />
        <NumberField label={t('settings.t2')} value={t2} min={0} max={1000000} step={5000} onChange={setT2} hint={t('settings.tierHint')} />
        <NumberField label={t('settings.t3')} value={t3} min={0} max={1000000} step={5000} onChange={setT3} hint={t('settings.tierHint')} />
        <NumberField label={t('settings.tier2Trigger')} value={tier2Trigger} min={1} max={10000} step={1} onChange={setTier2Trigger} />
        <NumberField label={t('settings.tier3Trigger')} value={tier3Trigger} min={1} max={10000} step={1} onChange={setTier3Trigger} />
      </Section>
      <Section title={t('settings.protection')}>
        <NumberField label={t('settings.preserveMsg')} value={preserveMsg} min={0} max={50} step={1} onChange={setPreserveMsg} />
        <NumberField label={t('settings.preserveTokens')} value={preserveTokens} min={0} max={100000} step={500} onChange={setPreserveTokens} />
        <ListField label={t('settings.protectedTools')} value={protectedTools} onChange={setProtectedTools} hint={t('settings.listHint')} />
        <ListField label={t('settings.latestTools')} value={latestTools} onChange={setLatestTools} hint={t('settings.listHint')} />
        <ListField label={t('settings.patterns')} value={patterns} onChange={setPatterns} hint={t('settings.listHint')} />
        <ListField label={t('settings.neverPreserve')} value={neverPreserve} onChange={setNeverPreserve} hint={t('settings.listHint')} />
      </Section>
      <Section title={t('settings.validation')}>
        <NumberField label={t('settings.minChars')} value={minChars} min={0} max={200000} step={500} onChange={setMinChars} />
        <NumberField label={t('settings.minSummary')} value={minSummary} min={0} max={5000} step={10} onChange={setMinSummary} />
        <NumberField label={t('settings.maxSummary')} value={maxSummary} min={100} max={100000} step={1000} onChange={setMaxSummary} />
        <NumberField label={t('settings.hard')} value={hardRatio} min={0.2} max={1} step={0.05} onChange={setHardRatio} />
      </Section>
      <Section title={t('settings.toolResults')}>
        <SwitchControl label={t('settings.ccrOn')} checked={ccrOn} onChange={setCcrOn} />
        <NumberField label={t('settings.ccrMin')} value={ccrMin} min={0} max={100000} step={500} onChange={setCcrMin} />
        <NumberField label={t('settings.ccrHead')} value={ccrHead} min={0} max={2000} step={16} onChange={setCcrHead} />
        <NumberField label={t('settings.ccrInline')} value={ccrInline} min={500} max={100000} step={500} onChange={setCcrInline} />
        <SwitchControl label={t('settings.absorbOn')} checked={absorbOn} onChange={setAbsorbOn} />
        <NumberField label={t('settings.absorbMin')} value={absorbMin} min={0} max={100000} step={500} onChange={setAbsorbMin} />
        <NumberField label={t('settings.absorbPct')} value={absorbPct} min={0} max={1} step={0.05} onChange={setAbsorbPct} />
      </Section>
      <Section title={t('settings.modelFace')}>
        <SwitchControl label={t('settings.modelDecided')} checked={modelDecided} onChange={setModelDecided} />
        <NumberField label={t('settings.decisionTokens')} value={decisionTokens} min={50} max={2000} step={50} onChange={setDecisionTokens} />
        <SwitchControl label={t('settings.requireNudge')} checked={requireNudge} onChange={setRequireNudge} />
        <SwitchControl label={t('settings.tail')} checked={tail} onChange={setTail} />
        <SwitchControl label={t('settings.blockOps')} checked={blockOps} onChange={setBlockOps} />
      </Section>
      <Section title={t('settings.fold')}>
        <NumberField label={t('settings.maxUnitChars')} value={maxUnitChars} min={5000} max={200000} step={1000} onChange={setMaxUnitChars} hint={t('settings.maxUnitCharsHint')} />
        <NumberField label={t('settings.maxBatch')} value={maxBatch} min={2000} max={500000} step={5000} onChange={setMaxBatch} />
        <SwitchControl label={t('settings.fillsGaps')} checked={fillsGaps} onChange={setFillsGaps} />
      </Section>
      <Section title={t('settings.recall')}>
        <NumberField label={t('settings.recallMax')} value={recallMax} min={500} max={50000} step={500} onChange={setRecallMax} />
      </Section>
      <Section title={t('settings.tasks')}>
        <NumberField label={t('settings.maxDepth')} value={maxDepth} min={0} max={5} step={1} onChange={setMaxDepth} />
        <SwitchControl label={t('settings.everyTurn')} checked={everyTurn} onChange={setEveryTurn} />
      </Section>
      <div className="taskline-save-actions">
        {message.length === 0 ? null : <span className={message === t('settings.saved') ? 'taskline-muted' : 'taskline-error'} role="status">{message}</span>}
        <Button variant="primary" size="sm" disabled={busy} onClick={save}>{t('settings.save')}</Button>
      </div>
    </div>
  )
}
