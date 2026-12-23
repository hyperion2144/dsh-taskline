/**
 * The taskline-enhanced Timeline panel (0.3.0).
 *
 * Registers on `sidebar.right.pane.tab` under the official Timeline's tab id
 * with `priority: 'builtin'` (different band from the official 'extension' — the
 * slot registry shadows the official body without duplicating tabs, dock, or start-page cards). The
 * rendered component is a fork of the official Panel: every official
 * capability and style is kept, and taskline's own records (per-task fold
 * badges and the summaries the model wrote when folding) are added on top.
 */
import React, { useSyncExternalStore } from 'react'
import type { ReactNode } from 'react'
import { createSnapshotStore } from '@deepseek-ai/dsh-client-store'
import { Panel } from './timeline/Panel.tsx'
import { SettingsPanel } from './settings.jsx'
import { dictionaries as settingsDictionaries } from './settings-locales.js'
import { createViewStore } from './timeline/store.ts'
import { startMinuteClock } from './timeline/clock.ts'
import { minuteAt, TIMELINE_CONFIG_ID } from './timeline/core/policy.ts'

const OFFICIAL_TIMELINE_ID = '@deepseek-ai/dsh-timeline'

export const name = 'taskline-ui'
export const inject = ['slots', 'connection', 'locale', 'configForms']

export function apply(ctx: {
  slots: {
    inject: (name: string, register: () => { dispose: () => void } | unknown) => unknown
    register: (declaration: Record<string, unknown>, component: unknown) => { dispose: () => void }
  }
  connection: { rpc: { call: (channel: string, method: string, payload: unknown, signal?: AbortSignal) => Promise<{ ok: boolean; value?: unknown; error?: { message?: string } }> } }
  locale: { getSnapshot: () => unknown; subscribe: (fn: () => void) => () => void; register: (ns: string, dicts: Record<string, Record<string, string>>) => () => void; bind: (ns: string) => (key: string) => string }
  configForms?: { get: (id: string) => { getSnapshot: () => unknown; subscribe: (fn: () => void) => () => void } | undefined }
  effect: (setup: () => () => void, name?: string) => unknown
}): void {
  const viewStore = createViewStore()
  // The framework injects the session-scope standard hooks (useProjection,
  // useStore, useSession, useTabInfo, t, actions) but not the four
  // plugin-owned sources the official Panel consumes (locale/settings/clock/
  // selection). Bind them here from our own services, as React hooks.
  const clock = createSnapshotStore(minuteAt(Date.now()))
  const stopClock = startMinuteClock((time) => { clock.set(time) })
  const selection = createSnapshotStore<string | null>(null)
  const settingsForm = ctx.configForms?.get?.(TIMELINE_CONFIG_ID)
  const bind = (source: { getSnapshot: () => unknown; subscribe: (fn: () => void) => () => void }) =>
    (selector: (value: never) => unknown): unknown =>
      useSyncExternalStore(
        (onChange) => source.subscribe(onChange),
        () => selector(source.getSnapshot() as never),
      )
  // The settings slot binds the `taskline` namespace; the folds tab carries its
  // own tables (it runs under the official `timeline` namespace). The Plugins
  // page restore of 0.2.0 reads settings.* from here.
  ctx.locale.register('taskline', settingsDictionaries)
  const tf = ctx.locale.bind('taskline')
  const useLocale = bind(ctx.locale)
  const useClock = bind(clock)
  const useSelection = bind(selection)
  const useSettings = bind(settingsForm ?? { getSnapshot: () => ({ value: null }), subscribe: () => () => {} })
  ctx.slots.inject('sidebar.right.pane.tab', () => ctx.slots.register(
    {
      name: 'sidebar.right.pane.tab',
      key: OFFICIAL_TIMELINE_ID,
      priority: 'builtin',
      locale: 'timeline',
      store: viewStore,
      inject: (sessionId: string) => ({
        readTaskline: () => callRead(ctx, sessionId),
        tf,
        useLocale,
        useClock,
        useSelection,
        useSettings,
      }),
    },
    TimelinePanelCover,
  ))
  // The Plugins page renders its settings section for bundles with a
  // `plugins.bundle.config` entry for this package name; 0.3.0's client
  // rewrite dropped this registration, so the settings form vanished.
  ctx.slots.inject('plugins.bundle.config', () => ctx.slots.register(
    {
      name: 'plugins.bundle.config',
      key: 'dsh-taskline',
      locale: 'taskline',
      inject: () => ({ settings: ctx.configForms?.get?.('taskline') }),
    },
    SettingsPanel,
  ))
  ctx.effect(() => stopClock, 'taskline-ui: minute clock')
}

class PanelBoundary extends React.Component<{ children?: ReactNode }, { error?: Error }> {
  state: { error?: Error } = {}
  static getDerivedStateFromError(error: Error) { return { error } }
  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('[TL] Panel crashed:', error.stack || error.message)
    try { sessionStorage.setItem('tl-crash', (error.stack || error.message || '').slice(0, 800)) } catch {}
  }
  render() {
    if (this.state.error) return null
    return this.props.children as ReactNode
  }
}

function TimelinePanelCover(props: Record<string, unknown>): ReactNode {
  const PanelAny = Panel as unknown as (p: Record<string, unknown>) => ReactNode
  return <PanelBoundary><PanelAny {...props} /></PanelBoundary>
}

async function callRead(ctx: {
  connection: { rpc: { call: (channel: string, method: string, payload: unknown, signal?: AbortSignal) => Promise<{ ok: boolean; value?: unknown; error?: { message?: string } }> } }
}, sessionId: string): Promise<{ tasks: unknown[]; folds: unknown[]; records: unknown[]; recalls: unknown[]; prunes: unknown[] }> {
  const result = await ctx.connection.rpc.call('/taskline', 'read', { sessionId })
  if (!result.ok || typeof result.value !== 'object' || result.value === null) {
    throw new Error(result.error?.message ?? 'taskline read failed')
  }
  const value = result.value as { tasks?: unknown[]; folds?: unknown[]; records?: unknown[]; recalls?: unknown[]; prunes?: unknown[] }
  return {
    tasks: value.tasks ?? [],
    folds: value.folds ?? [],
    records: value.records ?? [],
    recalls: value.recalls ?? [],
    prunes: value.prunes ?? [],
  }
}
