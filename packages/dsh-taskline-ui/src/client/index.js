// 0.3.0: the panel is the taskline-enhanced fork of the official Timeline
// panel, registered from cover.tsx (same sidebar tab id, priority -1). The
// legacy 0.2 components (TaskTree/Folds/Dock) stay for reference but nothing
// registers them; the entry point is cover.tsx.
export { name, apply } from './cover.tsx'
