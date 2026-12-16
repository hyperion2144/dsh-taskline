/** Segmented progress bar in the timeline plugin's style: parts by status, a quiet flow while active. */
import { formatProgress, label } from './format.js'


export function Progress({ value, status, label: caption, parts, small = false, t }) {
  const percent = formatProgress(value)
  const segmented = parts !== undefined && parts !== null
  const flow = status === 'active'
  const text = segmented
    // Part names and the separator come from the dictionaries: one language for the whole bar.
    ? Object.entries(parts).filter(([, part]) => part.fraction > 0).map(([state, part]) => `${label(t, `status.${state}`)} ${Math.round(part.fraction * 100)}%`).join(label(t, 'verb.separator'))
    : `${percent}%`
  return (
    <div
      className={`taskline-progress${small ? ' is-small' : ''}`}
      data-status={status}
      data-segmented={segmented ? true : undefined}
      role="progressbar"
      aria-label={caption}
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
