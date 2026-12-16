/** Composer dock in the timeline plugin's shape: a floating bar with the open task, progress and an open-tree action. */
import { useMemo } from 'react'
import { Button, IconRightUpOutlineRegular, Tooltip } from '@deepseek-ai/dsh-client-ui-primitives'

import { formatProgress, isOpen, measureTasks } from './format.js'
import { Progress } from './Progress.jsx'

export function Dock({ useProjection, openTree, t }) {
  const view = useProjection('taskline')
  const tasks = Array.isArray(view?.tasks) ? view.tasks : []
  const measures = useMemo(() => measureTasks(tasks), [tasks])
  if (tasks.length === 0) return null
  const overall = measures.get(null) ?? { progress: 0, status: 'pending', parts: undefined }
  const open = tasks.find((task) => task.id === view.openRootId) ?? tasks.find((task) => isOpen(task.status))
  const title = open?.title ?? (tasks.length === 1 ? tasks[0].title : t('dock.tasks', { count: tasks.length }))
  const status = open === undefined ? overall.status : 'active'
  return (
    <section className="taskline-dock" aria-label={t('tab.title')}>
      <div className="taskline-dock-bar" data-status={status} onClick={() => { openTree?.() }}>
        <Tooltip label={title} side="top" portal delayMs={500}>
          <span className="taskline-dock-title">{title}</span>
        </Tooltip>
        <Progress value={overall.progress} status={status} label={t('overview.title')} parts={overall.parts} t={t} />
        <span className="taskline-dock-percent">{formatProgress(overall.progress)}%</span>
        <Tooltip label={t('dock.open')} side="top" align="end" portal delayMs={500}>
          <Button size="sm" variant="ghost" className="taskline-dock-action" aria-label={t('dock.open')} onClick={(event) => { event.stopPropagation(); openTree?.() }}>
            <IconRightUpOutlineRegular size={16} />
          </Button>
        </Tooltip>
        <span className="taskline-dock-highlight" aria-hidden="true" />
      </div>
    </section>
  )
}
