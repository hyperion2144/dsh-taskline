![Taskline: a task rail whose finished nodes lead into the checked one](../icon.svg)

# Taskline

Taskline takes over DeepSeek Harness context compaction and folds history **by attributed unit**: closed tasks, the gaps between them, closed turns of an oversized open task, and groups of old checkpoints. Nothing becomes a fake task, and nothing is folded without an owner.

## How it works

- **Tasks own the conversation.** The model creates tasks explicitly (`task_tasks`), closes them when done, may plan ahead with `status: "pending"` and start later. One root task is started at a time; subtasks nest under it.
- **Pressure drives folding.** At the soft threshold the engine nudges the model to fold the oldest units itself with `compress({ units: [{ unitId, summary }] })` — its summaries follow a shared spec that keeps numbers, error codes, paths and open items. At the hard threshold, or after unanswered nudges, the engine folds automatically. A protected window (task → turn → count) keeps recent work intact.
- **Recall appends, never restores.** `recall({ unitId, query? })` appends the original text of a folded unit back into context; `recall({ query })` alone searches every folded unit and names the ones that match, appending nothing.
- **Sidebar.** A task tree grouped by status with progress, a detail page with note and status actions (the model is told about every change you make there), and a folds tab with per-task fold and recall records.
- **Tools.** `task_tree`, `task_tasks`, `task_read`, `compress`, `recall`.

## Settings

Pressure thresholds, nudge patience, chunk and batch sizes, recall cap and nesting depth live in the bundle's settings page (DSH settings service).
