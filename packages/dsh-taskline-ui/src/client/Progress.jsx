/** Segmented progress bar in the timeline plugin's style: parts by status, a quiet flow while active. */
import { formatProgress } from './format.js'

const PART_LABEL = { done: '已完成', active: '进行中', pending: '待开始', blocked: '受阻' }

export function Progress({ value, status, label, parts, small = false }) {
  const percent = formatProgress(value)
  const segmented = parts !== undefined && parts !== null
  const flow = status === 'active'
  const text = segmented
    ? Object.entries(parts).filter(([, part]) => part.fraction > 0).map(([state, part]) => `${PART_LABEL[state]} ${Math.round(part.fraction * 100)}%`).join('，')
    : `${percent}%`
  return (
    <div
      className={`taskline-progress${small ? ' is-small' : ''}`}
      data-status={status}
      data-segmented={segmented ? true : undefined}
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={percent}
      aria-valuetext={text}
      title={text}
    >
      {segmented
        ? Object.entries(parts).map(([state, part]) => (
          <span key={state} data-part={state} data-flow={state === 'active' && flow ? 'true' : undefined} style={{ width: `${part.fraction * 100}%` }} />
        ))
        : <span data-flow={flow ? 'true' : undefined} style={{ width: `${percent}%` }} />}
    </div>
  )
}
