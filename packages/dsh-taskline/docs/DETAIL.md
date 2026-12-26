![Taskline: a task rail whose finished nodes lead into the checked one](../icon.svg)

# Taskline

Taskline takes over DeepSeek Harness context compaction and folds history **by attributed unit**: tasks (owned by the official Timeline plugin), the gaps between them, and re-folded groups of old checkpoints. Nothing becomes a fake task, and nothing is folded without an owner.

## How it works

- **Timeline owns tasks.** Creating, status, notes and hierarchy all go through the Timeline plugin; taskline derives the attribution of each stretch of the conversation (t- numbering, segments, status) from its records and consumes that derived tree for folding, recall and the state row unchanged. The first start after installation enables Timeline automatically (once); when it is absent, taskline runs degraded and folds the conversation as gaps.
- **Task discipline.** One active task at a time, pause before switching, set done with a note in the same turn; the guard rejects Timeline calls that would break attribution and names violations in the state row.
- **Pressure drives folding.** At the soft threshold the engine nudges the model to fold the oldest units itself with `compress({ units: [{ unitId, summary }] })` — its summaries follow a shared spec that keeps numbers, error codes, paths and open items, and a unit may be folded with `discard`; at the hard threshold the engine folds in the task-driven order. A protected window keeps recent work intact.
- **Recall appends, never restores.** `recall({ unitId, query? })` returns the original text of a folded unit as a tool result; `query` alone searches every folded unit. Large tool results are stored on arrival (CCR) and the original stays in the log, retrieved page by page.
- **Interface.** Fold badges and summaries sit on the official Timeline panel (same key, higher priority, all official capabilities kept); the Folds tab lists fold and recall records by task.
- **Tools.** `task_read` (unit query), `compress`, `recall`, `taskline_retrieve`.

## Settings

Compression thresholds, summary tiers, protection, storage and prompts (`compress.*`), and the task discipline switches (`tasks.guard`, `tasks.autoEnableTimeline`) live in the taskline settings form on the Plugins page (saved through the DSH settings service); names and defaults follow billion-context.

From DSH 0.4 the taskline Plugins page also picks the model and reasoning effort for "Taskline folding summaries": every fold whose summary the engine writes follows it, by default the conversation's own model. With another model the fold sends only the folded span, without the replayed conversation prefix.
