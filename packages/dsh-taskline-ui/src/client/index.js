/**
 * taskline web client: right panel (tasks / folds), composer dock, tool cards,
 * settings — in the timeline plugin's design language (Harness tokens only,
 * status colours from the state palette, no emoji).
 */
import { Dock } from './Dock.jsx'
import { Panel } from './Panel.jsx'
import { SettingsPanel } from './settings.jsx'
import { installStyles } from './timeline.css.js'
import { ToolCard, TOOL_NAMES } from './ToolCard.jsx'
import { dictionaries } from './locales.js'
import { requestSelection } from './selection.js'
import { TasklineIcon } from './TasklineIcon.jsx'

// `locale` is a guarded service: the plugin must name it before `ctx.locale` resolves.
export const inject = ['slots', 'sidebarRightTabs', 'sidebarRight', 'connection', 'configForms', 'locale']


export function apply(ctx) {
  installStyles()
  // One namespace for every taskline string; slots tagged with it receive `t`.
  ctx.effect(() => ctx.locale.register('taskline', dictionaries), 'taskline: locale')
  const t = ctx.locale.bind('taskline')
  // The host writes its own texts (tools, prompts, nudges) in the UI language:
  // tell it whenever the active locale changes, and once the connection is up.
  ctx.effect(() => {
    // Only a real language change is worth a call: the snapshot also moves on
    // unrelated revisions, and a call per revision would loop with the host's
    // tool re-registration.
    let lastSynced = null
    const sync = () => {
      const active = ctx.locale.getSnapshot().active
      if (active === lastSynced) return
      lastSynced = active
      try {
        ctx.connection.rpc.call('/taskline', 'locale', { active }, new AbortController().signal).catch(() => { lastSynced = null })
      } catch {
        lastSynced = null
      }
    }
    const stopLocale = ctx.locale.subscribe(sync)
    sync()
    return () => { stopLocale() }
  }, 'taskline: host locale sync')
  ctx.slots.inject('conversation.input.dock', () =>
    ctx.slots.register({
      name: 'conversation.input.dock',
      id: 'taskline',
      order: 30,
      locale: 'taskline',
      inject: (sessionId) => ({ openTree: (taskId) => { requestSelection(sessionId, taskId); ctx.sidebarRight.openTabIn(sessionId, 'taskline') } }),
    }, Dock))
  for (const tool of TOOL_NAMES) {
    ctx.slots.inject('tool.call.toolview', () =>
      ctx.slots.register({
        name: 'tool.call.toolview',
        key: tool,
        locale: 'taskline',
        // A card opens the tree focused on the task it touched, when it knows one.
        inject: (sessionId) => ({ openTree: (taskId) => { requestSelection(sessionId, taskId); ctx.sidebarRight.openTabIn(sessionId, 'taskline') } }),
      }, ToolCard))
  }
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: 'dsh-taskline-ui',
    kind: 'taskline',
    priority: 'extension',
    title: () => t('tab.title'),
    // The guide entry is what the sidebar's tool list shows; without it taskline has no entry there.
    guide: [
      {
        id: 'taskline',
        order: 60,
        title: () => t('tab.title'),
        description: () => t('tab.guide'),
        icon: TasklineIcon,
      },
    ],
  }), 'taskline: right tab')
  ctx.slots.inject('sidebar.right.pane.tab', () =>
    ctx.slots.register({
      name: 'sidebar.right.pane.tab',
      key: 'dsh-taskline-ui',
      locale: 'taskline',
      inject: (sessionId) => ({
        sessionId,
        request: (method, payload) =>
          ctx.connection.rpc.call('/taskline', method, { sessionId, ...payload }, new AbortController().signal),
        requestTask: (payload) =>
          ctx.connection.rpc.call('/taskline', 'request', { sessionId, ...payload }, new AbortController().signal),
      }),
    }, Panel))
  ctx.slots.inject('plugins.bundle.config', () =>
    ctx.slots.register({
      name: 'plugins.bundle.config',
      key: 'dsh-taskline',
      inject: () => ({ settings: ctx.configForms.get('taskline') }),
      locale: 'taskline',
      inject: () => ({ settings: ctx.configForms.get('taskline') }),
    }, SettingsPanel))
}
