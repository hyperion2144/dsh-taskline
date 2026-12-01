window.__ModuleLoader__.load({
	id: "dsh-taskline-ui",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name in all)
    __defProp(target, name, { get: all[name], enumerable: true });
};
var __copyProps = (to, from, except, desc) => {
  if (from && typeof from === "object" || typeof from === "function") {
    for (let key of __getOwnPropNames(from))
      if (!__hasOwnProp.call(to, key) && key !== except)
        __defProp(to, key, { get: () => from[key], enumerable: !(desc = __getOwnPropDesc(from, key)) || desc.enumerable });
  }
  return to;
};
var __toCommonJS = (mod) => __copyProps(__defProp({}, "__esModule", { value: true }), mod);

// packages/dsh-taskline-ui/src/client/index.js
var index_exports = {};
__export(index_exports, {
  apply: () => apply,
  inject: () => inject
});
module.exports = __toCommonJS(index_exports);

// packages/dsh-taskline-ui/src/client/Dock.jsx
var import_react2 = require("react");
var import_dsh_client_ui_primitives2 = require("@deepseek-ai/dsh-client-ui-primitives");

// packages/dsh-taskline-ui/src/client/format.js
var import_react = require("react");
var import_dsh_client_ui_primitives = require("@deepseek-ai/dsh-client-ui-primitives");

// packages/dsh-taskline-ui/src/client/locales.js
var en = {
  "tab.title": "Tasks",
  "tab.guide": "Session tasks and context folding",
  "panel.title": "Tasks",
  "panel.guide": "Session tasks and context folding",
  "panel.unavailable": "Task data unavailable",
  "panel.recordError": "Task records cannot be parsed: {error}",
  "panel.issues": "{count} task records were rejected by the rules and skipped",
  "panel.renderError": "This part failed to render: {error}",
  "tab.tasks": "Tasks",
  "tab.folds": "Folds",
  "search.label": "Search",
  "search.tasks": "Search tasks\u2026",
  "search.folds": "Search folds and recalls\u2026",
  "status.pending": "Pending",
  "status.active": "Active",
  "status.paused": "Paused",
  "status.blocked": "Blocked",
  "status.done": "Done",
  "status.retired": "Retired",
  "kind.task": "Task",
  "kind.task-segment": "Task segment",
  "kind.task-partial": "Partial fold",
  "kind.gap": "Unattributed",
  "kind.summary-group": "Re-fold",
  "kind.tool-result": "Tool result",
  "kind.forced-span": "Forced span",
  "kind.external": "DSH native compaction",
  "overview.title": "Progress",
  "overview.tasks": "{done}/{total} tasks",
  "overview.folds": " \xB7 folded {count}\xD7",
  "overview.noFolds": "No folds yet",
  "badge.folded": "Folded {before} \u2192 {after}",
  "badge.partial": "Partial fold, {count} parts",
  "badge.inherited": "Inherited",
  "badge.foldedPlain": "Folded",
  "tree.label": "Tasks",
  "tree.progressOf": "{title} progress",
  "tree.more": "Show more ({count} left)",
  "tree.noMatch": "No matching tasks",
  "tree.tryAnother": "Try another keyword",
  "tree.empty": "No tasks in this session yet",
  "tree.emptyHint": "Before multi-step work, have the model create a task with task_tasks",
  "tree.noActive": "No task in progress",
  "tree.noActiveHint": "Before the next multi-step work, have the model create a task with task_tasks",
  "tree.groupDone": "Done",
  "tree.groupRetired": "Retired",
  "detail.back": "Back",
  "detail.status": "Status",
  "detail.inherited": " \xB7 inherited",
  "detail.range": "Message range",
  "detail.rangeOpen": "seq {start}\u2013\u2026",
  "detail.rangeClosed": "seq {start}\u2013{end}",
  "detail.folds": "Folds",
  "detail.foldsNone": "None",
  "detail.splitInto": "Split into {count} subtask(s); each part folds as its own unit",
  "detail.splitInto": "\u5DF2\u62C6\u5206\u4E3A {count} \u4E2A\u5B50\u4EFB\u52A1\uFF0C\u6BCF\u90E8\u5206\u5404\u81EA\u4F5C\u4E3A\u4E00\u4E2A\u5355\u5143\u6298\u53E0",
  "detail.distilledInto": "folded into {unit}",
  "detail.foldsCount": "{count}\xD7 \xB7 {before} \u2192 {after}",
  "detail.foldsCountPlain": "{count}\xD7",
  "detail.segments": "Parts",
  "detail.note": "Note",
  "detail.notePlaceholder": "Extra instructions for the model",
  "detail.saveNote": "Save note",
  "detail.foldSummaries": "Fold summaries",
  "detail.byModel": "model",
  "detail.byEngine": "engine",
  "detail.operationFailed": "The change was not applied",
  "detail.saveFailed": "The note was not saved",
  "action.start": "Start",
  "action.done": "Done",
  "action.pause": "Pause",
  "action.resume": "Resume",
  "action.blocked": "Block",
  "action.retire": "Retire",
  "action.reopen": "Reopen",
  "folds.label": "Folds",
  "folds.totalTitle": "Fold total",
  "folds.totalUnit": "\xD7",
  "folds.recallsCount": "{count} recalls",
  "folds.noRecalls": "No recalls",
  "folds.recalls": "Recalls",
  "folds.heading": "Fold records",
  "folds.unattributed": "Unattributed",
  "folds.groupMeta": "{count}\xD7 \xB7 {before} \u2192 {after}",
  "folds.groupCount": "{count}\xD7",
  "folds.unitsCount": "{count} units",
  "folds.hint": "{kind} \xB7 seq {from}\u2013{to} \xB7 {by}",
  "folds.loose": "Also replaced in this fold, no unit of their own ({count} nodes): seq {seqs}",
  "folds.modelSummary": "model summary",
  "folds.engineSummary": "engine summary",
  "folds.mixedSummary": "model + engine summary",
  "folds.model": "model",
  "folds.engine": "engine",
  "folds.mixed": "model + engine",
  "folds.external": "DSH native",
  "folds.externalHint": "Compacted by DSH itself (not by this plugin), seq {from}\u2013{to}; shown for accounting, not counted as our saving",
  "folds.moreUnits": "{count} more units",
  "folds.rebilled": "extra uncached {tokens}",
  "folds.rebilledHint": "Cache-miss tokens the next request had to send because this fold rewrote the context prefix.",
  "fold.truncated": "truncated",
  "folds.pruned": "Pruned tool results",
  "folds.prunedOne": "Pruned tool result",
  "folds.prunesCount": "{count} pruned",
  "folds.pruneHint": 'The middle of this tool result was cut in place; recall({ unitId: "pruned-{seq}", query }) returns passages of the original',
  "folds.noSummary": "No summary available",
  "folds.recallQuery": "query \u201C{query}\u201D",
  "folds.recallOriginal": "original",
  "folds.recallHint": "{unit} \xB7 {what} \xB7 {chars} chars",
  "folds.chars": "{count} chars",
  "folds.noMatch": "No matching records",
  "folds.empty": "No folds yet",
  "folds.ledger": "Cache hit rate",
  "folds.ledgerRequests": "{count} requests \xB7 {tokens} tokens sent",
  "folds.ledgerRepay": "re-billed after folds and prunes: {tokens} tokens ({percent})",
  "folds.ledgerOther": "other misses (cache expiry, rewrites by other plugins): {tokens} tokens",
  "folds.emptyHint": "Once a step of consumed content has grown foldable, the model folds it by task; the engine folds a step by itself after the wait",
  "dock.tasks": "{count} tasks",
  "dock.open": "Open the task tree",
  "card.task_tree": "Read task tree",
  "card.task_tasks": "Task change",
  "card.task_read": "Read tasks and foldable units",
  "card.compress": "Fold",
  "card.recall": "Recall",
  "card.pending": "In progress",
  "card.failed": "{title} failed",
  "card.showAll": "Show all {count}",
  "card.raw": "Raw data",
  "card.subtask": "Subtask \xB7 {id}",
  "card.units": "{count} units",
  "card.appended": "{count} passages returned",
  "card.items": "{count} items",
  "card.tasksOmitted": "{count} earlier finished tasks not listed",
  "card.andMore": "and {count} more",
  "card.foldUnits": "Fold {count} units",
  "card.recallPassages": "Recall {count} passages",
  "card.readSummary": "{tasks} tasks \xB7 {units} foldable units",
  "card.tasksCount": "{count} tasks",
  "card.query": " \xB7 query \u201C{query}\u201D",
  "verb.create": "New task",
  "verb.createChild": "New subtask",
  "verb.reopen": "Reopen",
  "verb.close": "Done",
  "verb.retire": "Retire",
  "verb.note": "Note",
  "verb.rename": "Rename",
  "verb.start": "Start",
  "verb.pause": "Pause",
  "verb.block": "Block",
  "verb.resume": "Resume",
  "verb.unstart": "Unstart",
  "verb.update": "Update",
  "verb.separator": ", ",
  "verb.colon": ": ",
  "settings.title": "Tasks and folding",
  "settings.hint": "Ratios are fractions of the model context window; 0 tokens means by window",
  "settings.triggers": "Triggers",
  "settings.band": "Pressure band (usage share that nudges at once)",
  "settings.escalationDerived": "The escalation band sits 5 points under the pressure band (billion-context derives it; there is no setting of its own).",
  "settings.emergency": "Emergency share (urgent nudge)",
  "settings.growth": "Growth gate (tokens since the low-water mark)",
  "settings.growthHint": "Flat by design, never scaled by the window (billion-context nudgeGrowthTokens)",
  "settings.minBenefit": "Minimum benefit (tokens; 0 = max(5000, 1% of the window))",
  "settings.minBenefitHint": "1 = no floor at all",
  "settings.guard": "Hold pressure-band nudges on estimate-grade readings",
  "settings.guardRounds": "Estimate rounds to hold before acting",
  "settings.tiers": "Tiered summaries",
  "settings.tiersOn": "Tier 2 distillation and tier 3 condensation (off = tier 1 only)",
  "settings.t1": "Tier 1 mass trigger (tokens; 0 = growth gate)",
  "settings.t2": "Tier 2 mass trigger (tokens; 0 = 1.5 \xD7 tier 1)",
  "settings.t3": "Tier 3 mass trigger (tokens; 0 = 1.5 \xD7 tier 1)",
  "settings.tierHint": "0 = derived from the growth gate (billion-context tierNudgeTokens)",
  "settings.tier2Trigger": "Tier 1 block count that triggers distillation",
  "settings.tier3Trigger": "Tier 2 block count that triggers condensation",
  "settings.protection": "Protection",
  "settings.preserveMsg": "Recent messages kept verbatim",
  "settings.preserveTokens": "Recent tokens kept verbatim",
  "settings.protectedTools": "Tools whose results never fold",
  "settings.latestTools": "Tools whose latest result never folds",
  "settings.patterns": "User-text patterns that never fold",
  "settings.neverPreserve": "Tools exempt from the recent zone",
  "settings.listHint": "Comma-separated tool names (or literal substrings for patterns)",
  "settings.validation": "Validation",
  "settings.minChars": "Minimum characters one compress folds",
  "settings.minSummary": "Summary floor (characters)",
  "settings.maxSummary": "Summary ceiling (characters)",
  "settings.hard": "Hard threshold (the engine folds past it)",
  "settings.toolResults": "Tool results",
  "settings.ccrOn": "Store large tool results on arrival (content-cached retrieval)",
  "settings.ccrMin": "Store results at this many tokens",
  "settings.ccrHead": "Characters of the original shown in the placeholder",
  "settings.ccrInline": "Retrieve pages at this many tokens",
  "settings.absorbOn": "Ask the model to distill large results right away (absorb)",
  "settings.absorbMin": "Absorb results at this many tokens",
  "settings.absorbPct": "Only absorb past this usage share (0 = always)",
  "settings.modelFace": "Model-facing switches",
  "settings.modelDecided": "Ask the model first whether a tier-1 nudge is worthwhile",
  "settings.decisionTokens": "Output budget of that side question (tokens)",
  "settings.requireNudge": "Refuse compress without a recent nudge",
  "settings.tail": "Recommend further folds in the compress receipt",
  "settings.blockOps": "Register taskline_retire and taskline_rewrite",
  "settings.hint": "Defaults mirror billion-context's compress.* configuration",
  "settings.pressure": "Pressure",
  "request.pending": 'Waiting for "{action}" to be confirmed',
  "request.hint": "Handled by the agent after its current step",
  "request.deliveryUnknown": 'Waiting for "{action}": delivery unconfirmed, the agent will still see the request in its next step',
  "settings.step": "One step of growth (tokens; 0 = by window)",
  "settings.stepHint": "0 = by the usable window (the model context window less the output a request reserves): 35% of it, never under 4,000 and never above half of it",
  "settings.hard": "Hard threshold (the engine folds)",
  "settings.wait": "Turns to wait after a nudge",
  "settings.autoFold": "Engine folds one step by itself after the wait (the hard threshold always folds)",
  "settings.fold": "Folding",
  "settings.maxUnitChars": "Max chars per fold unit (a task bigger than this must be split first)",
  "settings.maxUnitCharsHint": "A unit is never cut: closing a task over this ceiling is refused until the model splits it into contiguous subtasks; the summary ceiling stays 20,000 chars.",
  "settings.maxBatch": "Max tokens per batch (one transaction)",
  "settings.groupSize": "Summaries per re-fold group",
  "settings.fillsGaps": "Let the engine fold the units you skip between two you compress",
  "settings.pruneToolResults": "Prune large tool results of ended turns below the hard line (off by default; the hard line prunes anyway)",
  "settings.recall": "Recall",
  "settings.recallMax": "Recall page size in tokens (a query returns up to this much)",
  "settings.tasks": "Tasks",
  "settings.maxDepth": "Nesting depth (0 = none)",
  "settings.everyTurn": "Inject the task state at every turn (off: only when the session opens or the state changes)",
  "settings.notWritable": "Settings are not writable",
  "settings.saved": "Saved",
  "settings.saveFailed": "Save failed: {reason}",
  "settings.saveRejected": "Save rejected: DSH refused this write, so the config was not saved. Nothing was changed.",
  "settings.save": "Save"
};
var zh = {
  "tab.title": "\u4EFB\u52A1",
  "tab.guide": "\u4F1A\u8BDD\u4EFB\u52A1\u4E0E\u4E0A\u4E0B\u6587\u6298\u53E0",
  "panel.title": "\u4EFB\u52A1",
  "panel.guide": "\u4F1A\u8BDD\u4EFB\u52A1\u4E0E\u4E0A\u4E0B\u6587\u6298\u53E0",
  "panel.unavailable": "\u4EFB\u52A1\u6570\u636E\u4E0D\u53EF\u7528",
  "panel.recordError": "\u4EFB\u52A1\u8BB0\u5F55\u65E0\u6CD5\u89E3\u6790\uFF1A{error}",
  "panel.issues": "{count} \u6761\u4EFB\u52A1\u8BB0\u5F55\u88AB\u89C4\u5219\u62D2\u7EDD\uFF0C\u5DF2\u8DF3\u8FC7",
  "panel.renderError": "\u8FD9\u4E00\u5757\u6E32\u67D3\u5931\u8D25\uFF1A{error}",
  "tab.tasks": "\u4EFB\u52A1",
  "tab.folds": "\u6298\u53E0",
  "search.label": "\u641C\u7D22",
  "search.tasks": "\u641C\u7D22\u4EFB\u52A1\u2026",
  "search.folds": "\u641C\u7D22\u6298\u53E0\u8BB0\u5F55\u3001\u53D6\u56DE\u2026",
  "status.pending": "\u5F85\u5F00\u59CB",
  "status.active": "\u8FDB\u884C\u4E2D",
  "status.paused": "\u5DF2\u6682\u505C",
  "status.blocked": "\u53D7\u963B",
  "status.done": "\u5DF2\u5B8C\u6210",
  "status.retired": "\u5DF2\u7EC8\u6B62",
  "kind.task": "\u4EFB\u52A1",
  "kind.task-segment": "\u4EFB\u52A1\u5206\u6BB5",
  "kind.task-partial": "\u90E8\u5206\u6298\u53E0",
  "kind.gap": "\u672A\u5F52\u5C5E\u5BF9\u8BDD",
  "kind.summary-group": "\u518D\u6298\u53E0",
  "kind.tool-result": "\u5DE5\u5177\u7ED3\u679C",
  "kind.forced-span": "\u5F3A\u5236\u6298\u53E0",
  "kind.external": "DSH \u539F\u751F\u538B\u7F29",
  "overview.title": "\u8FDB\u5EA6",
  "overview.tasks": "{done}/{total} \u4E2A\u4EFB\u52A1",
  "overview.folds": " \xB7 \u6298\u53E0 {count} \u6B21",
  "overview.noFolds": "\u8FD8\u6CA1\u6709\u6298\u53E0",
  "badge.folded": "\u5DF2\u6298\u53E0 {before} \u2192 {after}",
  "badge.partial": "\u90E8\u5206\u6298\u53E0 {count} \u6BB5",
  "badge.inherited": "\u7EE7\u627F",
  "badge.foldedPlain": "\u5DF2\u6298\u53E0",
  "tree.label": "\u4EFB\u52A1",
  "tree.progressOf": "{title} \u8FDB\u5EA6",
  "tree.more": "\u663E\u793A\u66F4\u591A\uFF08\u8FD8\u6709 {count}\uFF09",
  "tree.noMatch": "\u6CA1\u6709\u5339\u914D\u7684\u4EFB\u52A1",
  "tree.tryAnother": "\u6362\u4E2A\u5173\u952E\u8BCD\u8BD5\u8BD5",
  "tree.empty": "\u5F53\u524D\u4F1A\u8BDD\u8FD8\u6CA1\u6709\u4EFB\u52A1",
  "tree.emptyHint": "\u5F00\u59CB\u591A\u6B65\u5DE5\u4F5C\u524D\uFF0C\u8BA9\u6A21\u578B\u7528 task_tasks \u5EFA\u4E00\u4E2A\u4EFB\u52A1",
  "tree.noActive": "\u6CA1\u6709\u8FDB\u884C\u4E2D\u7684\u4EFB\u52A1",
  "tree.noActiveHint": "\u5F00\u59CB\u65B0\u7684\u591A\u6B65\u5DE5\u4F5C\u524D\uFF0C\u8BA9\u6A21\u578B\u7528 task_tasks \u5EFA\u4E00\u4E2A\u4EFB\u52A1",
  "tree.groupDone": "\u5DF2\u5B8C\u6210",
  "tree.groupRetired": "\u5DF2\u7EC8\u6B62",
  "detail.back": "\u8FD4\u56DE",
  "detail.status": "\u72B6\u6001",
  "detail.inherited": " \xB7 \u7EE7\u627F",
  "detail.range": "\u6D88\u606F\u8303\u56F4",
  "detail.rangeOpen": "seq {start}\u2013\u2026",
  "detail.rangeClosed": "seq {start}\u2013{end}",
  "detail.folds": "\u6298\u53E0",
  "detail.foldsNone": "\u65E0",
  "detail.distilledInto": "\u5DF2\u5E76\u5165\u4E0A\u5C42\u6458\u8981 {unit}",
  "detail.foldsCount": "{count} \u6B21 \xB7 {before} \u2192 {after}",
  "detail.foldsCountPlain": "{count} \u6B21",
  "detail.segments": "\u5206\u6BB5",
  "detail.note": "\u5907\u6CE8",
  "detail.notePlaceholder": "\u7ED9\u6A21\u578B\u7684\u8865\u5145\u8BF4\u660E",
  "detail.saveNote": "\u4FDD\u5B58\u5907\u6CE8",
  "detail.foldSummaries": "\u6298\u53E0\u6458\u8981",
  "detail.byModel": "\u6A21\u578B",
  "detail.byEngine": "\u5F15\u64CE",
  "detail.operationFailed": "\u64CD\u4F5C\u5931\u8D25",
  "detail.saveFailed": "\u4FDD\u5B58\u5931\u8D25",
  "action.start": "\u5F00\u59CB",
  "action.done": "\u5B8C\u6210",
  "action.pause": "\u6682\u505C",
  "action.resume": "\u7EE7\u7EED",
  "action.blocked": "\u6807\u8BB0\u53D7\u963B",
  "action.retire": "\u7EC8\u6B62",
  "action.reopen": "\u91CD\u5F00",
  "folds.label": "\u6298\u53E0",
  "folds.totalTitle": "\u6298\u53E0\u5408\u8BA1",
  "folds.totalUnit": "\u6B21",
  "folds.recallsCount": "\u53D6\u56DE {count} \u6B21",
  "folds.noRecalls": "\u6CA1\u6709\u53D6\u56DE",
  "folds.recalls": "\u53D6\u56DE",
  "folds.heading": "\u6298\u53E0\u8BB0\u5F55",
  "folds.unattributed": "\u672A\u5F52\u5C5E\u5BF9\u8BDD",
  "folds.groupMeta": "{count} \u6B21 \xB7 {before} \u2192 {after}",
  "folds.groupCount": "{count} \u6B21",
  "folds.unitsCount": "{count} \u4E2A\u5355\u5143",
  "folds.hint": "{kind} \xB7 seq {from}\u2013{to} \xB7 {by}",
  "folds.loose": "\u672C\u6B21\u6298\u53E0\u4E00\u5E76\u66FF\u6362\u3001\u4E0D\u5C5E\u4E8E\u4EFB\u4F55\u5355\u5143\u7684 {count} \u4E2A\u8282\u70B9\uFF1Aseq {seqs}",
  "folds.modelSummary": "\u6A21\u578B\u6458\u8981",
  "folds.engineSummary": "\u5F15\u64CE\u6458\u8981",
  "folds.mixedSummary": "\u6A21\u578B + \u5F15\u64CE\u6458\u8981",
  "folds.model": "\u6A21\u578B",
  "folds.engine": "\u5F15\u64CE",
  "folds.mixed": "\u6A21\u578B + \u5F15\u64CE",
  "folds.external": "DSH \u539F\u751F",
  "folds.externalHint": "\u7531 DSH \u81EA\u5DF1\u538B\u7F29\uFF08\u4E0D\u662F\u672C\u63D2\u4EF6\uFF09\uFF0Cseq {from}\u2013{to}\uFF1B\u53EA\u8BB0\u8D26\uFF0C\u4E0D\u8BA1\u5165\u6211\u4EEC\u7684\u8282\u7701",
  "folds.moreUnits": "\u53E6\u6709 {count} \u4E2A\u5355\u5143",
  "folds.rebilled": "\u989D\u5916\u672A\u547D\u4E2D {tokens}",
  "folds.rebilledHint": "\u672C\u6B21\u6298\u53E0\u6539\u5199\u4E86\u4E0A\u4E0B\u6587\u524D\u7F00\uFF0C\u4E0B\u4E00\u4E2A\u8BF7\u6C42\u56E0\u6B64\u65B0\u589E\u7684\u7F13\u5B58\u672A\u547D\u4E2D tokens\u3002",
  "fold.truncated": "\u5DF2\u622A\u65AD",
  "folds.pruned": "\u88C1\u526A\u7684\u5DE5\u5177\u7ED3\u679C",
  "folds.prunedOne": "\u5DF2\u88C1\u526A\u7684\u5DE5\u5177\u7ED3\u679C",
  "folds.prunesCount": "\u88C1\u526A {count} \u6B21",
  "folds.pruneHint": '\u8FD9\u4E2A\u5DE5\u5177\u7ED3\u679C\u7684\u4E2D\u6BB5\u5DF2\u88AB\u539F\u5730\u88C1\u526A\uFF1B\u7528 recall({ unitId: "pruned-{seq}", query }) \u53D6\u56DE\u539F\u6587\u91CC\u547D\u4E2D\u7684\u6BB5\u843D',
  "folds.noSummary": "\u6CA1\u6709\u53EF\u7528\u6458\u8981",
  "folds.recallQuery": "\u67E5\u8BE2\u300C{query}\u300D",
  "folds.recallOriginal": "\u539F\u6587",
  "folds.recallHint": "{unit} \xB7 {what} \xB7 {chars} \u5B57",
  "folds.chars": "{count} \u5B57",
  "folds.noMatch": "\u6CA1\u6709\u5339\u914D\u7684\u8BB0\u5F55",
  "folds.empty": "\u8FD8\u6CA1\u6709\u6298\u53E0\u8BB0\u5F55",
  "folds.ledger": "\u7F13\u5B58\u547D\u4E2D\u7387",
  "folds.ledgerRequests": "{count} \u6B21\u8BF7\u6C42 \xB7 \u53D1\u9001 {tokens} tokens",
  "folds.ledgerRepay": "\u6298\u53E0\u4E0E\u88C1\u526A\u540E\u7684\u91CD\u4ED8\uFF1A{tokens} tokens\uFF08{percent}\uFF09",
  "folds.ledgerOther": "\u5176\u5B83\u672A\u547D\u4E2D\uFF08\u7F13\u5B58\u8FC7\u671F\u3001\u522B\u7684\u63D2\u4EF6\u6539\u5199\uFF09\uFF1A{tokens} tokens",
  "folds.emptyHint": "\u53EF\u6298\u53E0\u7684\u5185\u5BB9\u6512\u591F\u4E00\u6B65\u540E\uFF0C\u6A21\u578B\u6309\u4EFB\u52A1\u6298\u53E0\uFF1B\u7B49\u5F85\u8F6E\u6570\u8FC7\u540E\u7531\u5F15\u64CE\u6298\u4E00\u6B65",
  "dock.tasks": "{count} \u4E2A\u4EFB\u52A1",
  "dock.open": "\u6253\u5F00\u4EFB\u52A1\u6811",
  "card.task_tree": "\u8BFB\u53D6\u4EFB\u52A1\u6811",
  "card.task_tasks": "\u4EFB\u52A1\u53D8\u66F4",
  "card.task_read": "\u8BFB\u53D6\u4EFB\u52A1\u4E0E\u53EF\u6298\u53E0\u5355\u5143",
  "card.compress": "\u6298\u53E0",
  "card.recall": "\u53D6\u56DE",
  "card.pending": "\u8FDB\u884C\u4E2D",
  "card.failed": "{title}\u5931\u8D25",
  "card.showAll": "\u663E\u793A\u5168\u90E8 {count} \u9879",
  "card.raw": "\u539F\u59CB\u6570\u636E",
  "card.subtask": "\u5B50\u4EFB\u52A1 \xB7 {id}",
  "card.units": "{count} \u4E2A\u5355\u5143",
  "card.appended": "\u8FD4\u56DE {count} \u6BB5",
  "card.items": "{count} \u9879",
  "card.tasksOmitted": "\u53E6\u6709 {count} \u4E2A\u66F4\u65E9\u7684\u5DF2\u5B8C\u6210\u4EFB\u52A1\u672A\u5217\u51FA",
  "card.andMore": "\u7B49 {count} \u9879",
  "card.foldUnits": "\u6298\u53E0 {count} \u4E2A\u5355\u5143",
  "card.recallPassages": "\u53D6\u56DE {count} \u6BB5",
  "card.readSummary": "{tasks} \u4E2A\u4EFB\u52A1 \xB7 \u53EF\u6298\u53E0\u5355\u5143 {units} \u4E2A",
  "card.tasksCount": "{count} \u4E2A\u4EFB\u52A1",
  "card.query": " \xB7 \u67E5\u8BE2\u300C{query}\u300D",
  "verb.create": "\u65B0\u5EFA\u4EFB\u52A1",
  "verb.createChild": "\u65B0\u5EFA\u5B50\u4EFB\u52A1",
  "verb.reopen": "\u91CD\u5F00",
  "verb.close": "\u5B8C\u6210",
  "verb.retire": "\u7EC8\u6B62",
  "verb.note": "\u5907\u6CE8",
  "verb.rename": "\u6539\u540D",
  "verb.start": "\u5F00\u59CB",
  "verb.pause": "\u6682\u505C",
  "verb.block": "\u6807\u8BB0\u53D7\u963B",
  "verb.resume": "\u7EE7\u7EED",
  "verb.unstart": "\u53D6\u6D88\u5F00\u59CB",
  "verb.update": "\u66F4\u65B0",
  "verb.separator": "\u3001",
  "verb.colon": "\uFF1A",
  "settings.title": "\u4EFB\u52A1\u4E0E\u6298\u53E0",
  "settings.hint": "\u6BD4\u4F8B\u6309\u6A21\u578B\u4E0A\u4E0B\u6587\u7A97\u53E3\u8BA1\u7B97\uFF1B0 tokens \u8868\u793A\u6309\u7A97\u53E3\u81EA\u52A8",
  "settings.triggers": "\u89E6\u53D1",
  "settings.band": "\u538B\u529B\u5E26\uFF08\u5360\u7528\u5230\u8BE5\u6BD4\u4F8B\u7ACB\u5373\u63D0\u9192\uFF09",
  "settings.escalationDerived": "\u5347\u7EA7\u5E26\u56FA\u5B9A\u5728\u538B\u529B\u5E26\u4E0B\u65B9 5 \u4E2A\u767E\u5206\u70B9\uFF08billion-context \u7531\u538B\u529B\u5E26\u63A8\u5BFC\uFF0C\u65E0\u72EC\u7ACB\u8BBE\u7F6E\u9879\uFF09\u3002",
  "settings.emergency": "\u7D27\u6025\u7EBF\uFF08\u7D27\u6025\u63D0\u9192\uFF09",
  "settings.growth": "\u589E\u957F\u95E8\uFF08tokens\uFF0C\u81EA\u4E0A\u6B21\u63D0\u793A\u4EE5\u6765\u7684\u589E\u957F\uFF09",
  "settings.growthHint": "\u56FA\u5B9A\u503C\uFF0C\u4E0D\u968F\u7A97\u53E3\u7F29\u653E\uFF08billion-context nudgeGrowthTokens\uFF09",
  "settings.minBenefit": "\u6700\u5C0F\u6536\u76CA\uFF08tokens\uFF1B0 = max(5000, \u7A97\u53E3\u7684 1%)\uFF09",
  "settings.minBenefitHint": "\u586B 1 = \u4E0D\u8BBE\u4E0B\u9650",
  "settings.guard": "\u8BFB\u6570\u4E3A\u4F30\u7B97\u65F6\u6682\u7F13\u538B\u529B\u5E26\u63D0\u9192",
  "settings.guardRounds": "\u4F30\u7B97\u6863\u6700\u591A\u7B49\u51E0\u6B65",
  "settings.tiers": "\u5206\u5C42\u6458\u8981",
  "settings.tiersOn": "\u4E8C\u7EA7\u84B8\u998F\u4E0E\u4E09\u7EA7\u6D53\u7F29\uFF08\u5173 = \u53EA\u6709\u4E00\u7EA7\uFF09",
  "settings.t1": "\u4E00\u7EA7\u4F53\u91CF\u95E8\u69DB\uFF08tokens\uFF1B0 = \u589E\u957F\u95E8\uFF09",
  "settings.t2": "\u4E8C\u7EA7\u4F53\u91CF\u95E8\u69DB\uFF08tokens\uFF1B0 = \u4E00\u7EA7 \xD7 1.5\uFF09",
  "settings.t3": "\u4E09\u7EA7\u4F53\u91CF\u95E8\u69DB\uFF08tokens\uFF1B0 = \u4E00\u7EA7 \xD7 1.5\uFF09",
  "settings.tierHint": "0 = \u4ECE\u589E\u957F\u95E8\u6D3E\u751F\uFF08billion-context tierNudgeTokens\uFF09",
  "settings.tier2Trigger": "\u89E6\u53D1\u84B8\u998F\u7684\u4E00\u7EA7\u5757\u6570\u91CF",
  "settings.tier3Trigger": "\u89E6\u53D1\u6D53\u7F29\u7684\u4E8C\u7EA7\u5757\u6570\u91CF",
  "settings.protection": "\u4FDD\u62A4",
  "settings.preserveMsg": "\u8FD1\u671F\u539F\u6837\u4FDD\u7559\u7684\u6D88\u606F\u6761\u6570",
  "settings.preserveTokens": "\u8FD1\u671F\u539F\u6837\u4FDD\u7559\u7684 tokens",
  "settings.protectedTools": "\u7ED3\u679C\u6C38\u4E0D\u6298\u53E0\u7684\u5DE5\u5177",
  "settings.latestTools": "\u53EA\u4FDD\u6700\u65B0\u4E00\u6B21\u7ED3\u679C\u7684\u5DE5\u5177",
  "settings.patterns": "\u547D\u4E2D\u5373\u4E0D\u6298\u53E0\u7684\u7528\u6237\u6587\u672C\u5B57\u9762\u91CF",
  "settings.neverPreserve": "\u4E0D\u7B97\u5728\u8FD1\u671F\u533A\u91CC\u7684\u5DE5\u5177",
  "settings.listHint": "\u9017\u53F7\u5206\u9694\uFF08patterns \u4E3A\u5B57\u9762\u5B50\u4E32\uFF09",
  "settings.validation": "\u6821\u9A8C",
  "settings.minChars": "\u4E00\u6B21 compress \u81F3\u5C11\u6298\u53E0\u7684\u5B57\u7B26\u6570",
  "settings.minSummary": "\u6458\u8981\u4E0B\u9650\uFF08\u5B57\uFF09",
  "settings.maxSummary": "\u6458\u8981\u4E0A\u9650\uFF08\u5B57\uFF09",
  "settings.hard": "\u786C\u9608\u503C\uFF08\u8D85\u8FC7\u540E\u5F15\u64CE\u6298\u53E0\uFF09",
  "settings.toolResults": "\u5DE5\u5177\u7ED3\u679C",
  "settings.ccrOn": "\u5927\u5DE5\u5177\u7ED3\u679C\u5230\u8D27\u5373\u5165\u5E93\uFF08\u5185\u5BB9\u7F13\u5B58\u4E0E\u56DE\u53D6\uFF09",
  "settings.ccrMin": "\u5165\u5E93\u95E8\u69DB\uFF08tokens\uFF09",
  "settings.ccrHead": "\u5360\u4F4D\u91CC\u4FDD\u7559\u539F\u6587\u5F00\u5934\u7684\u5B57\u7B26\u6570",
  "settings.ccrInline": "\u53D6\u56DE\u6BCF\u9875 tokens",
  "settings.absorbOn": "\u8981\u6C42\u6A21\u578B\u7ACB\u5373\u84B8\u998F\u5927\u7ED3\u679C\uFF08absorb\uFF09",
  "settings.absorbMin": "absorb \u95E8\u69DB\uFF08tokens\uFF09",
  "settings.absorbPct": "\u5360\u7528\u8D85\u8FC7\u8BE5\u6BD4\u4F8B\u624D absorb\uFF080 = \u603B\u662F\uFF09",
  "settings.modelFace": "\u6A21\u578B\u9762\u5F00\u5173",
  "settings.modelDecided": "\u4E00\u7EA7\u63D0\u9192\u5148\u95EE\u6A21\u578B\u662F\u5426\u503C\u5F97\u538B\u7F29",
  "settings.decisionTokens": "\u65C1\u8DEF\u95EE\u8BE2\u7684\u8F93\u51FA\u9884\u7B97\uFF08tokens\uFF09",
  "settings.requireNudge": "\u6CA1\u6709\u8FD1\u671F\u63D0\u793A\u65F6\u62D2\u7EDD compress",
  "settings.tail": "compress \u56DE\u6267\u91CC\u63A8\u8350\u7EE7\u7EED\u6298\u53E0",
  "settings.blockOps": "\u6CE8\u518C taskline_retire \u4E0E taskline_rewrite",
  "settings.hint": "\u9ED8\u8BA4\u503C\u4E0E billion-context \u7684 compress.* \u914D\u7F6E\u4E00\u81F4",
  "settings.pressure": "\u538B\u529B",
  "request.pending": "\u7B49\u5F85\u300C{action}\u300D\u786E\u8BA4",
  "request.hint": "\u667A\u80FD\u4F53\u5B8C\u6210\u5F53\u524D\u6B65\u9AA4\u540E\u5904\u7406",
  "request.deliveryUnknown": "\u7B49\u5F85\u300C{action}\u300D\u786E\u8BA4\uFF1A\u672A\u786E\u8BA4\u9001\u8FBE\uFF0C\u667A\u80FD\u4F53\u4E0B\u4E00\u6B65\u4ECD\u4F1A\u770B\u5230\u8FD9\u6761\u8BF7\u6C42",
  "settings.step": "\u4E00\u6B65\u7684\u91CF\uFF08tokens\uFF0C0 = \u6309\u7A97\u53E3\uFF09",
  "settings.stepHint": "0 \u8868\u793A\u6309\u53EF\u7528\u7A97\u53E3\u81EA\u52A8\u7B97\uFF08\u6A21\u578B\u4E0A\u4E0B\u6587\u7A97\u53E3\u51CF\u53BB\u6BCF\u6B21\u8BF7\u6C42\u9884\u7559\u7684\u8F93\u51FA\uFF09\uFF1A\u7A97\u53E3\u7684 35%\uFF0C\u4E0D\u4F4E\u4E8E 4,000\uFF0C\u4E14\u4E0D\u8D85\u8FC7\u7A97\u53E3\u7684\u4E00\u534A",
  "settings.hard": "\u786C\u9608\u503C\uFF08\u5230\u8FBE\u540E\u5F15\u64CE\u81EA\u52A8\u6298\u53E0\uFF09",
  "settings.wait": "\u63D0\u793A\u540E\u7B49\u5F85\u8F6E\u6570",
  "settings.autoFold": "\u7B49\u5F85\u8F6E\u6570\u8FC7\u540E\u7531\u5F15\u64CE\u81EA\u52A8\u6298\u4E00\u6B65\uFF08\u786C\u9608\u503C\u4E0D\u53D7\u6B64\u5F00\u5173\u63A7\u5236\uFF09",
  "settings.fold": "\u6298\u53E0",
  "settings.maxUnitChars": "\u5355\u4E2A\u6298\u53E0\u5355\u5143\u4E0A\u9650\uFF08\u5B57\uFF0C\u8D85\u8FC7\u7684\u4EFB\u52A1\u9700\u8981\u5148\u62C6\u5206\uFF09",
  "settings.maxUnitCharsHint": "\u5355\u5143\u4E0D\u5207\u5206\uFF1A\u5173\u95ED\u8D85\u8FC7\u8FD9\u4E2A\u4E0A\u9650\u7684\u4EFB\u52A1\u4F1A\u88AB\u62D2\u7EDD\uFF0C\u76F4\u5230\u6A21\u578B\u628A\u5B83\u62C6\u6210\u8FDE\u7EED\u7684\u5B50\u4EFB\u52A1\uFF1B\u6458\u8981\u4E0A\u9650\u4ECD\u662F 20,000 \u5B57\u3002",
  "settings.maxBatch": "\u5355\u4E2A\u6298\u53E0\u6279\u4E0A\u9650\uFF08tokens\uFF0C\u4E00\u6B21\u66FF\u6362\uFF09",
  "settings.groupSize": "\u518D\u6298\u53E0\u6BCF\u7EC4\u6458\u8981\u6570",
  "settings.fillsGaps": "\u538B\u7F29\u65F6\u8DF3\u8FC7\u7684\u4E2D\u95F4\u5355\u5143\u7531\u5F15\u64CE\u4E00\u5E76\u6298\u53E0",
  "settings.pruneToolResults": "\u7EBF\u4E0B\u88C1\u526A\u5DF2\u7ED3\u675F\u8F6E\u6B21\u7684\u5927\u5DE5\u5177\u7ED3\u679C\uFF08\u9ED8\u8BA4\u5173\uFF1B\u786C\u9608\u503C\u4E0D\u53D7\u5F71\u54CD\uFF0C\u7167\u6837\u88C1\uFF09",
  "settings.recall": "\u53D6\u56DE",
  "settings.recallMax": "\u53D6\u56DE\u6BCF\u9875\u4E0A\u9650\uFF08tokens\uFF0C\u5E26\u67E5\u8BE2\u65F6\u7684\u8FD4\u56DE\u4E0A\u9650\uFF09",
  "settings.tasks": "\u4EFB\u52A1",
  "settings.maxDepth": "\u5D4C\u5957\u5C42\u6570\uFF080 = \u4E0D\u5D4C\u5957\uFF09",
  "settings.everyTurn": "\u6BCF\u8F6E\u5F00\u5934\u90FD\u6CE8\u5165\u4EFB\u52A1\u72B6\u6001\uFF08\u5173\u95ED\u65F6\u53EA\u5728\u4F1A\u8BDD\u5F00\u5934\u548C\u4EFB\u52A1\u72B6\u6001\u53D8\u5316\u65F6\u6CE8\u5165\uFF09",
  "settings.notWritable": "\u914D\u7F6E\u4E0D\u53EF\u5199",
  "settings.saved": "\u5DF2\u4FDD\u5B58",
  "settings.saveFailed": "\u4FDD\u5B58\u5931\u8D25 {reason}",
  "settings.saveRejected": "\u4FDD\u5B58\u88AB\u62D2\u7EDD\uFF1ADSH \u62D2\u7EDD\u4E86\u8FD9\u6B21\u5199\u5165\uFF0C\u914D\u7F6E\u6CA1\u6709\u4FDD\u5B58\uFF0C\u6CA1\u6709\u4EFB\u4F55\u6539\u52A8\u3002",
  "settings.save": "\u4FDD\u5B58"
};
var dictionaries = { en, zh };

// packages/dsh-taskline-ui/src/client/format.js
function formatTokens(value) {
  if (!Number.isFinite(value) || value <= 0) return "0";
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}m`;
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}k`;
  return String(Math.round(value));
}
var STATUS_TONE = Object.freeze({
  pending: "neutral",
  active: "info",
  paused: "neutral",
  blocked: "warning",
  done: "success",
  retired: "quiet"
});
var FALLBACK = dictionaries.en;
function label(t, key) {
  const text = typeof t === "function" ? t(key) : void 0;
  return typeof text === "string" && text !== "" ? text : FALLBACK[key] ?? key;
}
function statusLabel(status, t) {
  return label(t, `status.${status}`);
}
function kindLabel(kind, t) {
  return label(t, `kind.${kind}`);
}
function isOpen(status) {
  return status === "pending" || status === "active" || status === "paused" || status === "blocked";
}
function StatusTag({ status, t }) {
  return (0, import_react.createElement)(import_dsh_client_ui_primitives.Tag, { tone: STATUS_TONE[status] ?? "neutral" }, statusLabel(status, t));
}
function foldTotals(folds) {
  let tokens = 0;
  let after = 0;
  for (const fold of folds) {
    tokens += fold.tokens ?? 0;
    after += fold.afterTokens ?? 0;
  }
  return { tokens, after, count: folds.length };
}
function foldUnitsOf(folds, taskId) {
  const out = [];
  for (const fold of folds ?? []) {
    const units = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units : [fold];
    for (const unit of units) if ((unit.taskId ?? null) === taskId) out.push({ fold, unit });
  }
  return out;
}
function unitSizes(fold, unit) {
  if (Number.isFinite(unit.tokens) && Number.isFinite(unit.afterTokens)) return { tokens: unit.tokens, after: unit.afterTokens };
  const lead = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units[0] : fold;
  if ((unit.id ?? unit.unitId) === (lead.id ?? lead.unitId) && Number.isFinite(fold.tokens) && Number.isFinite(fold.afterTokens)) return { tokens: fold.tokens, after: fold.afterTokens };
  return null;
}
function unitTotals(list) {
  let tokens = 0;
  let after = 0;
  let sized = 0;
  for (const { fold, unit } of list) {
    const size = unitSizes(fold, unit);
    if (size === null) continue;
    sized += 1;
    tokens += size.tokens;
    after += size.after;
  }
  return { tokens: sized > 0 ? tokens : null, after: sized > 0 ? after : null, count: list.length };
}
function formatProgress(value) {
  const percent = Math.max(0, Math.min(1, Number.isFinite(value) ? value : 0)) * 100;
  return Math.round(Math.min(percent, value < 1 ? 99 : 100));
}
function measureTasks(tasks) {
  const children = /* @__PURE__ */ new Map();
  for (const task of tasks) {
    if (task.parentTaskId === null) continue;
    const list = children.get(task.parentTaskId) ?? [];
    list.push(task.id);
    children.set(task.parentTaskId, list);
  }
  const parts = /* @__PURE__ */ new Map();
  const leavesOf = (id) => {
    const own = children.get(id) ?? [];
    return own.length === 0 ? [id] : own.flatMap(leavesOf);
  };
  const byId = new Map(tasks.map((task) => [task.id, task]));
  const measure = (ids) => {
    const counts = { done: 0, active: 0, pending: 0, blocked: 0 };
    let progress = 0;
    for (const id of ids) {
      const task = byId.get(id);
      if (task === void 0) continue;
      const status2 = task.status === "retired" ? "done" : task.status;
      counts[status2] = (counts[status2] ?? 0) + 1;
      if (Array.isArray(task.done) && task.done[1] > 0) progress += Math.min(1, task.done[0] / task.done[1]);
      else if (status2 === "done") progress += 1;
    }
    const total = Math.max(1, ids.length);
    const fraction = (count) => count / total;
    const status = counts.blocked > 0 ? "blocked" : counts.active > 0 ? "active" : counts.done === ids.length && ids.length > 0 ? "done" : "pending";
    return {
      progress: progress / total,
      status,
      leaves: ids.length,
      parts: {
        done: { fraction: fraction(counts.done) },
        active: { fraction: fraction(counts.active) },
        pending: { fraction: fraction(counts.pending) },
        blocked: { fraction: fraction(counts.blocked) }
      }
    };
  };
  for (const task of tasks) parts.set(task.id, measure(leavesOf(task.id)));
  parts.set(null, measure(tasks.filter((task) => task.parentTaskId === null).flatMap((task) => leavesOf(task.id))));
  return parts;
}
function describeError(error) {
  if (error === void 0 || error === null) return String(error);
  if (typeof error === "string") return error;
  const message = error.message ?? error.code;
  if (typeof message === "string" && message !== "") return message;
  try {
    return JSON.stringify(error);
  } catch {
    return String(error);
  }
}

// packages/dsh-taskline-ui/src/client/Progress.jsx
var import_jsx_runtime = require("react/jsx-runtime");
var PART_LABEL = { done: "\u5DF2\u5B8C\u6210", active: "\u8FDB\u884C\u4E2D", pending: "\u5F85\u5F00\u59CB", blocked: "\u53D7\u963B" };
function Progress({ value, status, label: label3, parts, small = false }) {
  const percent = formatProgress(value);
  const segmented = parts !== void 0 && parts !== null;
  const flow = status === "active";
  const text = segmented ? Object.entries(parts).filter(([, part]) => part.fraction > 0).map(([state, part]) => `${PART_LABEL[state]} ${Math.round(part.fraction * 100)}%`).join("\uFF0C") : `${percent}%`;
  return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "div",
    {
      className: `taskline-progress${small ? " is-small" : ""}`,
      "data-status": status,
      "data-segmented": segmented ? true : void 0,
      role: "progressbar",
      "aria-label": label3,
      "aria-valuemin": 0,
      "aria-valuemax": 100,
      "aria-valuenow": percent,
      "aria-valuetext": text,
      title: text,
      children: segmented ? Object.entries(parts).map(([state, part]) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "data-part": state, "data-flow": state === "active" && flow ? "true" : void 0, style: { width: `${part.fraction * 100}%` } }, state)) : /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "data-flow": flow ? "true" : void 0, style: { width: `${percent}%` } })
    }
  );
}

// packages/dsh-taskline-ui/src/client/Dock.jsx
var import_jsx_runtime2 = require("react/jsx-runtime");
function Dock({ useProjection, openTree, t }) {
  const view = useProjection("taskline");
  const tasks = Array.isArray(view?.tasks) ? view.tasks : [];
  const measures = (0, import_react2.useMemo)(() => measureTasks(tasks), [tasks]);
  if (tasks.length === 0) return null;
  const overall = measures.get(null) ?? { progress: 0, status: "pending", parts: void 0 };
  const open = tasks.find((task) => task.id === view.openRootId) ?? tasks.find((task) => isOpen(task.status));
  const title = open?.title ?? (tasks.length === 1 ? tasks[0].title : t("dock.tasks", { count: tasks.length }));
  const status = open === void 0 ? overall.status : "active";
  return /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("section", { className: "taskline-dock", "aria-label": t("tab.title"), children: /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("div", { className: "taskline-dock-bar", "data-status": status, onClick: () => {
    openTree?.();
  }, children: [
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Tooltip, { label: title, side: "top", portal: true, delayMs: 500, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "taskline-dock-title", children: title }) }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(Progress, { value: overall.progress, status, label: t("overview.title"), parts: overall.parts }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)("span", { className: "taskline-dock-percent", children: [
      formatProgress(overall.progress),
      "%"
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Tooltip, { label: t("dock.open"), side: "top", align: "end", portal: true, delayMs: 500, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.Button, { size: "sm", variant: "ghost", className: "taskline-dock-action", "aria-label": t("dock.open"), onClick: (event) => {
      event.stopPropagation();
      openTree?.();
    }, children: /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_dsh_client_ui_primitives2.IconRightUpOutlineRegular, { size: 16 }) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { className: "taskline-dock-highlight", "aria-hidden": "true" })
  ] }) });
}

// packages/dsh-taskline-ui/src/client/Panel.jsx
var import_react6 = require("react");

// packages/dsh-taskline-ui/src/client/Details.jsx
var import_react3 = require("react");
var import_dsh_client_ui_primitives3 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime3 = require("react/jsx-runtime");
var ACTIONS = {
  start: { icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconPlayOutlineRegular, { size: 16 }) },
  done: { icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconCheckOutlineRegular, { size: 16 }) },
  pause: { icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconPauseOutlineRegular, { size: 16 }) },
  resume: { icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconPlayOutlineRegular, { size: 16 }) },
  blocked: { icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconWarningOutlineRegular, { size: 16 }) },
  retire: { icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconStopFillRegular, { size: 16 }), danger: true },
  reopen: { icon: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconPlayOutlineRegular, { size: 16 }) }
};
function fallbackActions(status) {
  const open = isOpen(status);
  return ["start", "done", "pause", "resume", "blocked", "retire", "reopen"].filter((action) => {
    if (action === "start") return status === "pending";
    if (action === "resume") return status === "paused" || status === "blocked";
    if (action === "reopen") return !open;
    if (action === "pause") return open && status !== "paused";
    if (action === "blocked") return open && status !== "blocked";
    return open;
  });
}
function Details({ task, folds, requests = [], request, requestTask, onBack, onError, t }) {
  const [note, setNote] = (0, import_react3.useState)(task.note ?? "");
  const [busy, setBusy] = (0, import_react3.useState)(false);
  const waiting = requests.find((entry) => entry.id === task.id && entry.outcome === "pending");
  const ownFolds = foldUnitsOf(folds, task.id);
  const totals = unitTotals(ownFolds);
  const act = async (action) => {
    setBusy(true);
    try {
      const response = await (requestTask ?? ((payload) => request("request", payload)))({ action, id: task.id });
      if (response?.ok === false) onError(describeError(response?.error) || t("detail.operationFailed"));
    } catch (error) {
      onError(describeError(error));
    } finally {
      setBusy(false);
    }
  };
  const saveNote = async () => {
    setBusy(true);
    try {
      const response = await request("patch", { patches: [{ id: task.id, note }] });
      if (response?.ok === false) onError(describeError(response?.error) || t("detail.saveFailed"));
    } catch (error) {
      onError(describeError(error));
    } finally {
      setBusy(false);
    }
  };
  const button = (status) => {
    const spec = ACTIONS[status];
    return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(import_dsh_client_ui_primitives3.Button, { variant: "outline", size: "sm", className: "taskline-task-action", "data-action": status, "data-danger": spec.danger ? "true" : void 0, disabled: busy || waiting !== void 0, onClick: () => {
      act(status);
    }, children: [
      spec.icon,
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t(`action.${status}`) })
    ] }, status);
  };
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "taskline-detail-page", children: [
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("header", { className: "taskline-detail-header", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { variant: "ghost", size: "sm", className: "taskline-icon-button", "aria-label": t("detail.back"), title: t("detail.back"), "data-detail-back": true, onClick: onBack, children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.IconChevronLeftOutlineRegular, { size: 18 }) }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h2", { children: task.title }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(StatusTag, { status: task.status, t }),
      task.distilledInto ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "taskline-muted", children: [
        " \xB7 ",
        t("detail.distilledInto", { unit: task.distilledInto })
      ] }) : null,
      Array.isArray(task.splitInto) && task.splitInto.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "taskline-muted", children: [
        " \xB7 ",
        t("detail.splitInto", { count: task.splitInto.length })
      ] }) : null
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "taskline-detail-scroll", children: [
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("dl", { className: "taskline-task-metrics", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: t("detail.status") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("dd", { children: [
            statusLabel(task.status, t),
            task.inherited ? t("detail.inherited") : ""
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: t("detail.range") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { children: (task.segments ?? [{ startSeq: task.startSeq, endSeq: task.endSeq }]).map((segment, index) => /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { children: [
            index > 0 ? "; " : "",
            segment.endSeq === null ? t("detail.rangeOpen", { start: segment.startSeq }) : t("detail.rangeClosed", { start: segment.startSeq, end: segment.endSeq })
          ] }, `${segment.startSeq}-${index}`)) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: t("detail.folds") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dd", { children: ownFolds.length === 0 ? t("detail.foldsNone") : totals.tokens === null || totals.after === null ? t("detail.foldsCountPlain", { count: ownFolds.length }) : t("detail.foldsCount", { count: ownFolds.length, before: formatTokens(totals.tokens), after: formatTokens(totals.after) }) })
        ] }),
        Array.isArray(task.done) ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("dt", { children: t("detail.segments") }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("dd", { children: [
            task.done[0],
            " / ",
            task.done[1]
          ] })
        ] }) : null
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "taskline-annotation-editor", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("label", { children: [
          t("detail.note"),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("textarea", { value: note, placeholder: t("detail.notePlaceholder"), onChange: (event) => {
            setNote(event.target.value);
          } })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_dsh_client_ui_primitives3.Button, { variant: "outline", size: "sm", disabled: busy, onClick: saveNote, children: t("detail.saveNote") }) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "taskline-task-controls", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "taskline-task-grid", children: ["start", "done", "pause", "resume", "blocked", "retire", "reopen"].filter((action) => (task.requestable ?? fallbackActions(task.status)).includes(action)).map((action) => button(action)) }),
        waiting !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("p", { className: "taskline-muted taskline-request-hint", role: "status", children: [
          waiting.delivery === "unknown" ? t("request.deliveryUnknown", { action: t(`action.${waiting.action}`) }) : t("request.pending", { action: t(`action.${waiting.action}`) }),
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "taskline-request-hint-detail", children: t("request.hint") })
        ] }) : null
      ] }),
      ownFolds.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "taskline-annotations", children: [
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("h3", { children: t("detail.foldSummaries") }),
        /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("ul", { className: "taskline-annotation-list", children: ownFolds.map(({ fold, unit }, index) => {
          const size = unitSizes(fold, unit);
          return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("li", { className: "taskline-annotation", children: [
            /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: "taskline-annotation-heading", children: [
              /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("strong", { children: unit.title || task.title }),
              size === null ? null : /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "taskline-fold-badge", children: [
                formatTokens(size.tokens),
                " \u2192 ",
                formatTokens(size.after)
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("time", { children: [
                (unit.by ?? fold.by) === "model" ? t("detail.byModel") : t("detail.byEngine"),
                " \xB7 seq ",
                unit.fromSeq,
                "\u2013",
                unit.toSeq
              ] })
            ] }),
            unit.summary ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("div", { className: "taskline-annotation-body", children: unit.summary }) : null
          ] }, `${unit.id ?? unit.unitId}-${index}`);
        }) })
      ] }) : null
    ] })
  ] });
}

// packages/dsh-taskline-ui/src/client/Panel.jsx
var import_dsh_client_ui_primitives6 = require("@deepseek-ai/dsh-client-ui-primitives");

// packages/dsh-taskline-ui/src/client/Folds.jsx
var import_react4 = require("react");
var import_dsh_client_ui_primitives4 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime4 = require("react/jsx-runtime");
var GROUP_ROWS = 10;
function FoldRow({ entry, titleOf, t }) {
  const { fold, units, taskId } = entry;
  const [open, setOpen] = (0, import_react4.useState)(false);
  const first = units[0];
  const title = units.length > 1 ? t("folds.unitsCount", { count: units.length }) : first.title || (first.taskId ? titleOf.get(first.taskId) : null) || kindLabel(first.kind, t);
  const sized = units.map((unit) => unitSizes(fold, unit)).filter(Boolean);
  const tokens = sized.reduce((sum, size) => sum + size.tokens, 0);
  const after = sized.reduce((sum, size) => sum + size.after, 0);
  const external = fold.counted === false || fold.by === "external";
  const writers = new Set(units.map((unit) => unit.by ?? fold.by));
  const by = external ? "external" : writers.size > 1 ? "mixed" : writers.has("model") ? "model" : "engine";
  const span = fold.span ?? { fromSeq: fold.fromSeq, toSeq: fold.toSeq };
  const loose = Array.isArray(fold.loose) ? fold.loose.length : 0;
  const hint = external ? t("folds.externalHint", { from: span.fromSeq, to: span.toSeq }) : t("folds.hint", { kind: kindLabel(first.kind, t), from: span.fromSeq, to: span.toSeq, by: by === "model" ? t("folds.modelSummary") : by === "engine" ? t("folds.engineSummary") : t("folds.mixedSummary") });
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("li", { className: "taskline-annotation taskline-annotation-compact", "data-kind": first.kind, children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("button", { type: "button", className: "taskline-report-link", title: hint, "aria-expanded": open ? "true" : void 0, onClick: () => {
      setOpen((value) => !value);
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { title, children: title }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.Tag, { tone: by === "engine" ? "quiet" : by === "external" ? "neutral" : "info", children: by === "model" ? t("folds.model") : by === "engine" ? t("folds.engine") : by === "external" ? t("folds.external") : t("folds.mixed") }),
      sized.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "taskline-fold-badge", children: [
        formatTokens(tokens),
        " \u2192 ",
        formatTokens(after)
      ] }) : null,
      Math.round(fold.tier ?? 1) >= 2 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { className: "taskline-fold-badge", children: [
        "T",
        Math.round(fold.tier ?? 1)
      ] }) : null,
      fold.rebilled !== null && fold.rebilled !== void 0 && fold.rebilled > 0 && (taskId ?? null) === (fold.taskId ?? null) ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "taskline-fold-rebill", title: t("folds.rebilledHint"), children: t("folds.rebilled", { tokens: formatTokens(fold.rebilled) }) }) : null
    ] }),
    open ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-fold-body", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "taskline-report-meta", children: hint }),
      loose > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "taskline-report-meta", children: t("folds.loose", { count: loose, seqs: fold.loose.slice(0, 8).join(", ") + (loose > 8 ? ", \u2026" : "") }) }) : null,
      units.map((unit) => /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-fold-unit", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-report-meta", children: [
          unit.id ?? unit.unitId,
          " \xB7 seq ",
          unit.fromSeq,
          "\u2013",
          unit.toSeq,
          " \xB7 ",
          unit.by === "model" ? t("folds.model") : t("folds.engine"),
          unit.truncated === true ? ` \xB7 ${t("fold.truncated")}` : ""
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "taskline-fold-summary", children: unit.summary || fold.summary || t("folds.noSummary") })
      ] }, unit.id ?? unit.unitId))
    ] }) : null
  ] });
}
function More({ remaining, onMore, t }) {
  return remaining > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("li", { className: "taskline-more-row", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.Button, { variant: "ghost", size: "sm", className: "taskline-more", onClick: onMore, children: t("tree.more", { count: remaining }) }) }) : null;
}
function FoldGroup({ name, entries, titleOf, filtering, t }) {
  const [open, setOpen] = (0, import_react4.useState)(false);
  const [limit, setLimit] = (0, import_react4.useState)(GROUP_ROWS);
  const expanded = open || filtering;
  const sized = entries.flatMap((entry) => entry.units.map((unit) => unitSizes(entry.fold, unit))).filter(Boolean);
  const tokens = sized.reduce((sum, size) => sum + size.tokens, 0);
  const after = sized.reduce((sum, size) => sum + size.after, 0);
  const meta = sized.length > 0 ? t("folds.groupMeta", { count: entries.length, before: formatTokens(tokens), after: formatTokens(after) }) : t("folds.groupCount", { count: entries.length });
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-group taskline-fold-group", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      import_dsh_client_ui_primitives4.DisclosureRow,
      {
        icon: expanded ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.IconChevronDownOutlineRegular, { size: 16 }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.IconChevronRightOutlineRegular, { size: 16 }),
        title: name,
        open: expanded,
        expandable: true,
        expandOnRowClick: true,
        onToggle: () => {
          setOpen((value) => !value);
        },
        keepContentWhenOpen: true,
        collapsedContent: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "taskline-muted taskline-group-meta", children: meta })
      }
    ),
    expanded ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("ul", { className: "taskline-annotation-list taskline-group-body", children: [
      entries.slice(0, limit).map((entry, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(FoldRow, { entry, titleOf, t }, `${entry.fold.atSeq}-${entry.taskId ?? "gap"}-${index}`)),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(More, { remaining: entries.length - limit, onMore: () => {
        setLimit((value) => value + GROUP_ROWS);
      }, t })
    ] }) : null
  ] });
}
function RecallRow({ recall, taskTitle, t }) {
  const what = recall.query ? t("folds.recallQuery", { query: recall.query }) : t("folds.recallOriginal");
  const hint = t("folds.recallHint", { unit: recall.unitId, what, chars: recall.chars });
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("li", { className: "taskline-annotation taskline-annotation-compact", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("button", { type: "button", className: "taskline-report-link", title: hint, children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: taskTitle ?? recall.unitId }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.Tag, { tone: "neutral", children: recall.query ? t("folds.recallQuery", { query: recall.query }) : t("folds.recallOriginal") }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "taskline-muted", children: t("folds.chars", { count: recall.chars }) })
  ] }) });
}
function PruneRow({ prune, taskTitle, t }) {
  const sized = Number.isFinite(prune.before) && Number.isFinite(prune.after);
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("li", { className: "taskline-annotation taskline-annotation-compact", "data-kind": "prune", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("button", { type: "button", className: "taskline-report-link", title: t("folds.pruneHint", { seq: prune.seq }), children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: taskTitle ?? t("folds.prunedOne") }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.Tag, { tone: "neutral", children: `pruned-${prune.seq}` }),
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "taskline-muted", children: [prune.tool, sized ? `${formatTokens(prune.before)} \u2192 ${formatTokens(prune.after)}` : null].filter(Boolean).join(" \xB7 ") })
  ] }) });
}
function PruneGroup({ name, prunes, titleOf, filtering, t }) {
  const [open, setOpen] = (0, import_react4.useState)(false);
  const [limit, setLimit] = (0, import_react4.useState)(GROUP_ROWS);
  const expanded = open || filtering;
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-group taskline-prune-group", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      import_dsh_client_ui_primitives4.DisclosureRow,
      {
        icon: expanded ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.IconChevronDownOutlineRegular, { size: 16 }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.IconChevronRightOutlineRegular, { size: 16 }),
        title: name,
        open: expanded,
        expandable: true,
        expandOnRowClick: true,
        onToggle: () => {
          setOpen((value) => !value);
        },
        keepContentWhenOpen: true,
        collapsedContent: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "taskline-muted taskline-group-meta", children: t("folds.groupCount", { count: prunes.length }) })
      }
    ),
    expanded ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("ul", { className: "taskline-annotation-list taskline-group-body", children: [
      prunes.slice(0, limit).map((prune, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(PruneRow, { prune, taskTitle: prune.taskId ? titleOf.get(prune.taskId) ?? prune.taskId : null, t }, `prune-${prune.atSeq}-${index}`)),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(More, { remaining: prunes.length - limit, onMore: () => {
        setLimit((value) => value + GROUP_ROWS);
      }, t })
    ] }) : null
  ] });
}
function taskOfUnit(unitId) {
  const match = /^(t-[\d.]+?)(#.*)?$/.exec(String(unitId ?? ""));
  return match === null ? null : match[1];
}
function RecallGroup({ name, recalls, titleOf, filtering, t }) {
  const [open, setOpen] = (0, import_react4.useState)(false);
  const [limit, setLimit] = (0, import_react4.useState)(GROUP_ROWS);
  const expanded = open || filtering;
  const titleFor = (recall) => titleOf.get(recall.unitId) ?? titleOf.get(taskOfUnit(recall.unitId) ?? "");
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-group taskline-recall-group", children: [
    /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
      import_dsh_client_ui_primitives4.DisclosureRow,
      {
        icon: expanded ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.IconChevronDownOutlineRegular, { size: 16 }) : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_dsh_client_ui_primitives4.IconChevronRightOutlineRegular, { size: 16 }),
        title: name,
        open: expanded,
        expandable: true,
        expandOnRowClick: true,
        onToggle: () => {
          setOpen((value) => !value);
        },
        keepContentWhenOpen: true,
        collapsedContent: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { className: "taskline-muted taskline-group-meta", children: t("folds.groupCount", { count: recalls.length }) })
      }
    ),
    expanded ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("ul", { className: "taskline-annotation-list taskline-group-body", children: [
      recalls.slice(0, limit).map((recall, index) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(RecallRow, { recall, taskTitle: titleFor(recall), t }, `recall-${index}`)),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(More, { remaining: recalls.length - limit, onMore: () => {
        setLimit((value) => value + GROUP_ROWS);
      }, t })
    ] }) : null
  ] });
}
var formatPercent = (value) => `${Math.round((value ?? 0) * 1e3) / 10}%`;
function Folds({ folds: allFolds, recalls: allRecalls, prunes: allPrunes = [], tasks, ledger = null, query = "", t }) {
  const titleOf = new Map((tasks ?? []).map((task) => [task.id, task.title]));
  const needle = query.trim().toLowerCase();
  const filtering = needle !== "";
  const foldMatches = (fold) => needle === "" || (fold.title ?? "").toLowerCase().includes(needle) || (titleOf.get(fold.taskId) ?? "").toLowerCase().includes(needle) || Array.isArray(fold.units) && fold.units.some((unit) => (unit.title ?? "").toLowerCase().includes(needle));
  const recallMatches = (recall) => needle === "" || (titleOf.get(recall.unitId) ?? "").toLowerCase().includes(needle) || (titleOf.get(taskOfUnit(recall.unitId) ?? "") ?? "").toLowerCase().includes(needle) || (recall.query ?? "").toLowerCase().includes(needle);
  const pruneMatches = (prune) => needle === "" || (prune.tool ?? "").toLowerCase().includes(needle) || (titleOf.get(prune.taskId) ?? "").toLowerCase().includes(needle);
  const folds = filtering ? allFolds.filter(foldMatches) : allFolds;
  const recalls = filtering ? allRecalls.filter(recallMatches) : allRecalls;
  const prunes = filtering ? allPrunes.filter(pruneMatches) : allPrunes;
  if (folds.length === 0 && recalls.length === 0 && prunes.length === 0) {
    if (filtering) {
      return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-empty", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { children: t("folds.noMatch") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "taskline-muted", children: t("tree.tryAnother") })
      ] });
    }
    return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { children: t("folds.empty") }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "taskline-muted", children: t("folds.emptyHint") })
    ] });
  }
  const entries = [];
  for (const fold of folds) {
    const units = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units : [fold];
    const byTask = /* @__PURE__ */ new Map();
    for (const unit of units) {
      const key = unit.taskId ?? null;
      const list = byTask.get(key) ?? [];
      list.push(unit);
      byTask.set(key, list);
    }
    for (const [taskId, list] of byTask) entries.push({ fold, taskId, units: list });
  }
  const groups = /* @__PURE__ */ new Map();
  for (const entry of entries) {
    const key = entry.taskId ?? null;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(entry);
  }
  const totals = foldTotals(folds);
  const recallGroups = /* @__PURE__ */ new Map();
  for (const recall of recalls) {
    const key = taskOfUnit(recall.unitId);
    if (!recallGroups.has(key)) recallGroups.set(key, []);
    recallGroups.get(key).push(recall);
  }
  const pruneGroups = /* @__PURE__ */ new Map();
  for (const prune of prunes) {
    const key = prune.taskId ?? null;
    if (!pruneGroups.has(key)) pruneGroups.set(key, []);
    pruneGroups.get(key).push(prune);
  }
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("section", { className: "taskline-folds", "aria-label": t("folds.label"), children: [
    folds.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-overview taskline-fold-total", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "taskline-overview-title", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("folds.totalTitle") }) }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "taskline-overall", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("strong", { children: [
        totals.count,
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("folds.totalUnit") })
      ] }) }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-task-stats", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: recalls.length > 0 ? t("folds.recallsCount", { count: recalls.length }) : t("folds.noRecalls") }),
        prunes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("folds.prunesCount", { count: prunes.length }) }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("span", { children: [
          formatTokens(totals.tokens),
          " \u2192 ",
          formatTokens(totals.after),
          " tokens"
        ] })
      ] })
    ] }) : null,
    ledger !== null && ledger !== void 0 && ledger.hitRate !== null && ledger.hitRate !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-overview taskline-cache-ledger", children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "taskline-overview-title", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: t("folds.ledger") }) }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("div", { className: "taskline-overall", children: /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: formatPercent(ledger.hitRate) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "taskline-task-stats", children: [
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("folds.ledgerRequests", { count: ledger.requests, tokens: formatTokens(ledger.input) }) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("folds.ledgerRepay", { tokens: formatTokens(ledger.compRepay), percent: formatPercent(ledger.compShare) }) }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("span", { children: t("folds.ledgerOther", { tokens: formatTokens(ledger.other) }) })
      ] })
    ] }) : null,
    recalls.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h3", { className: "taskline-heading", children: t("folds.recalls") }),
      [...recallGroups.entries()].map(([taskId, list]) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(RecallGroup, { name: taskId === null ? t("folds.unattributed") : titleOf.get(taskId) ?? taskId, recalls: list, titleOf, filtering, t }, taskId ?? "gap"))
    ] }) : null,
    prunes.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h3", { className: "taskline-heading", children: t("folds.pruned") }),
      [...pruneGroups.entries()].map(([taskId, list]) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(PruneGroup, { name: taskId === null ? t("folds.unattributed") : titleOf.get(taskId) ?? taskId, prunes: list, titleOf, filtering, t }, taskId ?? "none"))
    ] }) : null,
    folds.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("h3", { className: "taskline-heading", children: t("folds.heading") }),
      [...groups.entries()].map(([taskId, list]) => /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(FoldGroup, { name: taskId === null ? t("folds.unattributed") : titleOf.get(taskId) ?? taskId, entries: list, titleOf, filtering, t }, taskId ?? "gap"))
    ] }) : null
  ] });
}

// packages/dsh-taskline-ui/src/client/selection.js
var pending = /* @__PURE__ */ new Map();
var listeners = /* @__PURE__ */ new Map();
function requestSelection(sessionId, taskId) {
  if (taskId === void 0 || taskId === null) return;
  const list = listeners.get(sessionId);
  if (list !== void 0 && list.length > 0) {
    for (const listener of list) listener(taskId);
    return;
  }
  pending.set(sessionId, taskId);
}
function subscribeSelection(sessionId, listener) {
  const list = listeners.get(sessionId) ?? [];
  list.push(listener);
  listeners.set(sessionId, list);
  return () => {
    const current = listeners.get(sessionId) ?? [];
    listeners.set(sessionId, current.filter((entry) => entry !== listener));
  };
}
function takeSelection(sessionId) {
  const taskId = pending.get(sessionId);
  if (taskId === void 0) return void 0;
  pending.delete(sessionId);
  return taskId;
}

// packages/dsh-taskline-ui/src/client/TaskTree.jsx
var import_react5 = require("react");
var import_dsh_client_ui_primitives5 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime5 = require("react/jsx-runtime");
function FoldBadge({ folds, t }) {
  if (folds.length === 0) return null;
  const totals = unitTotals(folds);
  const partial = folds.some(({ unit }) => unit.kind === "task-partial" || unit.kind === "task-segment" || unit.kind === "forced-span");
  const text = totals.tokens === null || totals.after === null ? t("badge.foldedPlain") : partial && totals.after >= totals.tokens ? t("badge.partial", { count: folds.length }) : t("badge.folded", { before: formatTokens(totals.tokens), after: formatTokens(totals.after) });
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "taskline-fold-badge", "data-partial": partial ? "true" : void 0, title: folds.map(({ unit }) => unit.summary || unit.title).join("\n\n"), children: text });
}
function Leaf({ status }) {
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "taskline-leaf", "data-status": status, "aria-hidden": "true", children: status === "done" || status === "retired" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives5.IconCheckOutlineRegular, { size: 14 }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "taskline-status-dot" }) });
}
var PAGE = 10;
function StatusGroup({ title, items, render, tone, filtering, t }) {
  const [open, setOpen] = (0, import_react5.useState)(false);
  const [limit, setLimit] = (0, import_react5.useState)(PAGE);
  const expanded = open || filtering;
  const shown = expanded ? items.slice(0, limit) : [];
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-group", "data-tone": tone, children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      import_dsh_client_ui_primitives5.DisclosureRow,
      {
        icon: expanded ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives5.IconChevronDownOutlineRegular, { size: 16 }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives5.IconChevronRightOutlineRegular, { size: 16 }),
        title,
        open: expanded,
        expandable: true,
        expandOnRowClick: true,
        onToggle: () => {
          setOpen((value) => !value);
        },
        keepContentWhenOpen: true,
        collapsedContent: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "taskline-count", children: items.length })
      }
    ),
    expanded ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("ul", { className: "taskline-tasks taskline-group-body", children: [
      shown.map(render),
      items.length > shown.length ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("li", { className: "taskline-more-row", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives5.Button, { variant: "ghost", size: "sm", className: "taskline-more", onClick: () => {
        setLimit((value) => value + PAGE);
      }, children: t("tree.more", { count: items.length - shown.length }) }) }) : null
    ] }) : null
  ] });
}
function TaskTree({ tasks: allTasks, folds, requests = [], selectedId, onSelect, query = "", t }) {
  const waitingOf = new Map(requests.filter((request) => request.outcome === "pending").map((request) => [request.id, request]));
  const [collapsed, setCollapsed] = (0, import_react5.useState)(() => /* @__PURE__ */ new Set());
  const needle = query.trim().toLowerCase();
  const matches = (0, import_react5.useMemo)(() => {
    const set = /* @__PURE__ */ new Set();
    if (needle === "") return set;
    for (const task of allTasks) {
      if (task.title.toLowerCase().includes(needle) || (task.note ?? "").toLowerCase().includes(needle)) set.add(task.id);
    }
    const byId = new Map(allTasks.map((task) => [task.id, task]));
    for (const id of [...set]) {
      let parent = byId.get(id)?.parentTaskId ?? null;
      while (parent !== null && !set.has(parent)) {
        set.add(parent);
        parent = byId.get(parent)?.parentTaskId ?? null;
      }
    }
    return set;
  }, [allTasks, needle]);
  const filtering = needle !== "";
  const tasks = filtering ? allTasks.filter((task) => matches.has(task.id)) : allTasks;
  const measures = (0, import_react5.useMemo)(() => measureTasks(allTasks), [allTasks]);
  const childrenOf = (0, import_react5.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    for (const task of tasks) {
      const list = map.get(task.parentTaskId ?? null) ?? [];
      list.push(task);
      map.set(task.parentTaskId ?? null, list);
    }
    return map;
  }, [tasks]);
  const foldsOf = (0, import_react5.useMemo)(() => {
    const map = /* @__PURE__ */ new Map();
    for (const fold of folds) {
      const units = Array.isArray(fold.units) && fold.units.length > 0 ? fold.units : [fold];
      for (const unit of units) {
        if (unit.taskId === null || unit.taskId === void 0) continue;
        const list = map.get(unit.taskId) ?? [];
        list.push({ fold, unit });
        map.set(unit.taskId, list);
      }
    }
    return map;
  }, [folds]);
  const toggle = (id) => setCollapsed((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const overall = measures.get(null);
  const allRoots = childrenOf.get(null) ?? [];
  const inProgress = allRoots.filter((task) => isOpen(task.status));
  const byCompletion = (left, right) => (right.endSeq ?? 0) - (left.endSeq ?? 0);
  const doneRoots = allRoots.filter((task) => task.status === "done").sort(byCompletion);
  const retiredRoots = allRoots.filter((task) => task.status === "retired").sort(byCompletion);
  const doneLeaves = Math.round(overall.progress * overall.leaves);
  const totals = foldTotals(folds);
  const status = overall.status;
  const rowOf = (task) => {
    if (task === void 0) return null;
    const nested = childrenOf.has(task.id);
    const measure = measures.get(task.id) ?? overall;
    const expanded = !collapsed.has(task.id);
    const ownFolds = foldsOf.get(task.id) ?? [];
    const selected = task.id === selectedId;
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("li", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-task", "data-status": measure.status, "data-selected": selected ? "true" : void 0, "data-closed": measure.status === "done" || measure.status === "retired" ? "true" : void 0, children: [
        nested ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("button", { type: "button", className: "taskline-disclosure", "aria-label": task.title, "aria-expanded": expanded, onClick: () => {
          toggle(task.id);
        }, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "taskline-caret", "data-expanded": expanded ? "true" : void 0, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives5.IconChevronRightOutlineRegular, { size: 14 }) }) }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Leaf, { status: task.status }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("button", { type: "button", className: "taskline-task-title", "data-task-id": task.id, onClick: () => {
          onSelect?.(task.id);
        }, title: statusLabel(task.status, t), children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: task.title }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("small", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(StatusTag, { status: task.status, t }),
            task.inherited ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives5.Tag, { tone: "quiet", children: t("badge.inherited") }) : null,
            waitingOf.has(task.id) ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_dsh_client_ui_primitives5.Tag, { tone: "quiet", children: t("request.pending", { action: t(`action.${waitingOf.get(task.id).action}`) }) }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(FoldBadge, { folds: ownFolds, t }),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "taskline-task-id", children: task.id }),
            task.note ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "taskline-task-note", children: task.note }) : null
          ] })
        ] }),
        nested ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Progress, { small: true, label: t("tree.progressOf", { title: task.title }), value: measure.progress, status: measure.status, parts: measure.parts }) : null,
        nested ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "taskline-percent", children: [
          formatProgress(measure.progress),
          "%"
        ] }) : null
      ] }),
      nested && expanded ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { children: rows2(task.id) }) : null
    ] }, task.id);
  };
  const rows2 = (parent) => (childrenOf.get(parent) ?? []).map(rowOf);
  const rowsOf = (list) => list.map(rowOf);
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "taskline-task-tree", "aria-label": t("tree.label"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-overview", "data-status": status, children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-overview-title", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("strong", { children: t("overview.title") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(StatusTag, { status, t })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-overall", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(Progress, { label: t("overview.title"), value: overall.progress, status, parts: overall.parts }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("strong", { children: [
          formatProgress(overall.progress),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: "%" })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-task-stats", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
          t("overview.tasks", { done: doneLeaves, total: overall.leaves }),
          folds.length > 0 ? t("overview.folds", { count: folds.length }) : ""
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: totals.tokens > 0 ? `${formatTokens(totals.tokens)} \u2192 ${formatTokens(totals.after)} tokens` : t("overview.noFolds") })
      ] })
    ] }),
    filtering && allRoots.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: t("tree.noMatch") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "taskline-muted", children: t("tree.tryAnother") })
    ] }) : allRoots.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: t("tree.empty") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "taskline-muted", children: t("tree.emptyHint") })
    ] }) : inProgress.length === 0 && !filtering ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "taskline-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: t("tree.noActive") }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "taskline-muted", children: t("tree.noActiveHint") })
    ] }) : null,
    inProgress.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "taskline-tasks", children: rowsOf(inProgress) }) : null,
    doneRoots.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(StatusGroup, { title: t("tree.groupDone"), items: doneRoots, render: rowOf, tone: "success", filtering, t }) : null,
    retiredRoots.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(StatusGroup, { title: t("tree.groupRetired"), items: retiredRoots, render: rowOf, tone: "quiet", filtering, t }) : null
  ] });
}

// packages/dsh-taskline-ui/src/client/Panel.jsx
var import_jsx_runtime6 = require("react/jsx-runtime");
var TABS = ["tasks", "folds"];
var Boundary = class extends import_react6.Component {
  state = { error: null };
  static getDerivedStateFromError(error) {
    return { error };
  }
  componentDidUpdate(previous) {
    if (previous.resetKey !== this.props.resetKey && this.state.error !== null) this.setState({ error: null });
  }
  render() {
    if (this.state.error !== null) {
      return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "taskline-error", role: "alert", children: this.props.t("panel.renderError", { error: describeError(this.state.error) }) });
    }
    return this.props.children;
  }
};
function Panel({ useProjection, request, requestTask, sessionId, t }) {
  const [requested, setRequested] = (0, import_react6.useState)(() => takeSelection(sessionId) ?? null);
  const [tab, setTab] = (0, import_react6.useState)("tasks");
  const [selectedId, setSelectedId] = (0, import_react6.useState)(null);
  const [error, setError] = (0, import_react6.useState)("");
  const [query, setQuery] = (0, import_react6.useState)("");
  const view = useProjection("taskline");
  const requestRef = (0, import_react6.useRef)(request);
  requestRef.current = request;
  (0, import_react6.useEffect)(() => {
    requestRef.current("read", {}).catch(() => {
    });
  }, []);
  (0, import_react6.useEffect)(() => {
    if (sessionId === void 0) return;
    return subscribeSelection(sessionId, (taskId) => {
      setTab("tasks");
      setSelectedId(taskId);
      setError("");
    });
  }, [sessionId]);
  (0, import_react6.useEffect)(() => {
    if (requested === null) return;
    setTab("tasks");
    setSelectedId(requested);
    setRequested(null);
  }, [requested]);
  if (view === null || view === void 0 || !Array.isArray(view.tasks)) {
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "dsh-taskline", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("div", { className: "taskline-empty", children: t("panel.unavailable") }) });
  }
  if (view.error !== null && view.error !== void 0) {
    return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-taskline", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("header", { className: "taskline-panel-header", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: t("panel.title") }) }) }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "taskline-error", role: "alert", children: t("panel.recordError", { error: view.error }) })
    ] });
  }
  const tasks = view.tasks;
  const folds = view.folds ?? [];
  const recalls = view.recalls ?? [];
  const prunes = view.prunes ?? [];
  const requests = view.requests ?? [];
  const ledger = view.ledger ?? null;
  const selected = selectedId === null ? null : tasks.find((task) => task.id === selectedId) ?? null;
  const detail = tab === "tasks" && selected !== null;
  const onKey = (event) => {
    const index = TABS.indexOf(tab);
    const next = event.key === "Home" ? TABS[0] : event.key === "End" ? TABS[1] : event.key === "ArrowRight" || event.key === "ArrowLeft" ? TABS[(index + (event.key === "ArrowRight" ? 1 : TABS.length - 1)) % TABS.length] : void 0;
    if (next === void 0) return;
    event.preventDefault();
    setTab(next);
    event.currentTarget.parentElement?.querySelector(`[data-tab="${next}"]`)?.focus();
  };
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "dsh-taskline", "data-detail": detail ? "task" : void 0, children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("header", { className: "taskline-panel-header", children: /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("span", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("strong", { children: t("panel.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("small", { children: t("panel.guide") })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("div", { className: "taskline-tabs", role: "tablist", "aria-label": t("panel.title"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("button", { type: "button", role: "tab", "data-tab": "tasks", "aria-selected": tab === "tasks", onClick: () => {
        setTab("tasks");
      }, onKeyDown: onKey, children: t("tab.tasks") }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("button", { type: "button", role: "tab", "data-tab": "folds", "aria-selected": tab === "folds", onClick: () => {
        setTab("folds");
      }, onKeyDown: onKey, children: [
        t("tab.folds"),
        /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("span", { className: "taskline-tab-count", "aria-hidden": "true", children: folds.length })
      ] })
    ] }),
    error.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("p", { className: "taskline-error", role: "alert", children: error }) : null,
    (view.issues ?? []).length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("details", { className: "taskline-notice taskline-issues", children: [
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("summary", { children: t("panel.issues", { count: (view.issues ?? []).length }) }),
      /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("ul", { className: "taskline-details", children: (view.issues ?? []).map((issue, index) => /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("li", { children: [
        issue.op,
        issue.id ? ` ${issue.id}` : "",
        "\uFF1A",
        issue.message
      ] }, `${issue.op}-${index}`)) })
    ] }) : null,
    detail ? null : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      import_dsh_client_ui_primitives6.Input,
      {
        className: "taskline-search",
        icon: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_dsh_client_ui_primitives6.IconSearchOutlineRegular, { size: 16 }),
        type: "search",
        placeholder: tab === "folds" ? t("search.folds") : t("search.tasks"),
        "aria-label": t("search.label"),
        value: query,
        onChange: (event) => {
          setQuery(event.target.value);
        }
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Boundary, { t, resetKey: `${tab}-${selectedId ?? ""}-${query}`, children: tab === "folds" ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Folds, { folds, recalls, prunes, tasks, ledger, query, t }) : detail ? /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(Details, { task: selected, folds, requests, request, requestTask, onBack: () => {
      setSelectedId(null);
      setError("");
    }, onError: setError, t }, `detail-${selected.id}`) : /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(TaskTree, { tasks, folds, requests, selectedId, onSelect: setSelectedId, query, t }) })
  ] });
}

// packages/dsh-taskline-ui/src/client/settings.jsx
var import_react7 = require("react");
var import_dsh_client_ui_primitives7 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime7 = require("react/jsx-runtime");
function Section({ title, children }) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("section", { className: "taskline-settings-section", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h2", { children: title }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "taskline-config-controls", children })
  ] });
}
function NumberField({ label: label3, value, min, max, step, onChange, hint }) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("label", { className: "taskline-setting", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "taskline-setting-label", children: label3 }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(import_dsh_client_ui_primitives7.Input, { type: "number", min, max, step, value, onChange: (event) => {
      onChange(event.target.value);
    } }),
    hint ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("small", { className: "taskline-muted taskline-setting-hint", children: hint }) : null
  ] });
}
function SwitchControl({ checked, onChange, label: label3 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "taskline-switch-control", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "taskline-setting-label", children: label3 }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "taskline-switch-row", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(import_dsh_client_ui_primitives7.Switch, { checked, onChange, label: label3 }) })
  ] });
}
function ListField({ label: label3, value, onChange, hint }) {
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("label", { className: "taskline-setting", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: "taskline-setting-label", children: label3 }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(import_dsh_client_ui_primitives7.Input, { type: "text", value, onChange: (event) => {
      onChange(event.target.value);
    } }),
    hint ? /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("small", { className: "taskline-muted taskline-setting-hint", children: hint }) : null
  ] });
}
var listValue = (entries) => (entries ?? []).map(String).join(", ");
var listEntries = (text) => text.split(",").map((entry) => entry.trim()).filter((entry) => entry.length > 0);
var num = (value) => Number(value);
function SettingsPanel({ settings, t }) {
  const subscribe = (callback) => settings === void 0 ? () => {
  } : settings.subscribe(callback);
  const getSnapshot = () => settings === void 0 ? void 0 : settings.getSnapshot();
  const snapshot = (0, import_react7.useSyncExternalStore)(subscribe, getSnapshot);
  const value = snapshot?.value ?? {};
  const c = value.compress ?? {};
  const [band, setBand] = (0, import_react7.useState)(c.maxContextLimit ?? 0.75);
  const [emergency, setEmergency] = (0, import_react7.useState)(c.emergencyThresholdPercent ?? 0.95);
  const [growth, setGrowth] = (0, import_react7.useState)(c.nudgeGrowthTokens ?? 5e4);
  const [minBenefit, setMinBenefit] = (0, import_react7.useState)(c.minPressureBenefitTokens ?? 0);
  const [guard, setGuard] = (0, import_react7.useState)(c.requireUsageSampleForPressure ?? true);
  const [guardRounds, setGuardRounds] = (0, import_react7.useState)(c.maxEstimateHoldRounds ?? 2);
  const [tiers, setTiers] = (0, import_react7.useState)(c.tiers ?? true);
  const [t1, setT1] = (0, import_react7.useState)(c.tierNudgeTokens?.t1 ?? 0);
  const [t2, setT2] = (0, import_react7.useState)(c.tierNudgeTokens?.t2 ?? 0);
  const [t3, setT3] = (0, import_react7.useState)(c.tierNudgeTokens?.t3 ?? 0);
  const [tier2Trigger, setTier2Trigger] = (0, import_react7.useState)(c.tier2Trigger ?? 1e3);
  const [tier3Trigger, setTier3Trigger] = (0, import_react7.useState)(c.tier3Trigger ?? 2e3);
  const [preserveMsg, setPreserveMsg] = (0, import_react7.useState)(c.preserveRecentMessages ?? 3);
  const [preserveTokens, setPreserveTokens] = (0, import_react7.useState)(c.preserveRecentTokens ?? 5e3);
  const [protectedTools, setProtectedTools] = (0, import_react7.useState)(listValue(c.protectedTools));
  const [latestTools, setLatestTools] = (0, import_react7.useState)(listValue(c.protectedLatestTools));
  const [patterns, setPatterns] = (0, import_react7.useState)(listValue(c.protectedUserPatterns));
  const [neverPreserve, setNeverPreserve] = (0, import_react7.useState)(listValue(c.neverPreserveRecentTools ?? ["recall", "read", "bash"]));
  const [minChars, setMinChars] = (0, import_react7.useState)(c.minCompressRangeChars ?? 5e3);
  const [minSummary, setMinSummary] = (0, import_react7.useState)(c.minSummaryLength ?? 50);
  const [maxSummary, setMaxSummary] = (0, import_react7.useState)(c.maxSummaryLength ?? 2e4);
  const [hardRatio, setHardRatio] = (0, import_react7.useState)(c.hardRatio ?? 0.85);
  const [ccrOn, setCcrOn] = (0, import_react7.useState)(c.ccr?.enabled ?? true);
  const [ccrMin, setCcrMin] = (0, import_react7.useState)(c.ccr?.minToolTokens ?? 4e3);
  const [ccrHead, setCcrHead] = (0, import_react7.useState)(c.ccr?.maxHeadChars ?? 96);
  const [ccrInline, setCcrInline] = (0, import_react7.useState)(c.ccr?.retrieveInlineTokens ?? 4e3);
  const [absorbOn, setAbsorbOn] = (0, import_react7.useState)(c.absorb?.enabled ?? false);
  const [absorbMin, setAbsorbMin] = (0, import_react7.useState)(c.absorb?.minToolTokens ?? 4e3);
  const [absorbPct, setAbsorbPct] = (0, import_react7.useState)(c.absorb?.contextThresholdPct ?? 0);
  const [modelDecided, setModelDecided] = (0, import_react7.useState)(c.nudgeModelDecided ?? false);
  const [decisionTokens, setDecisionTokens] = (0, import_react7.useState)(c.nudgeDecisionMaxTokens ?? 200);
  const [requireNudge, setRequireNudge] = (0, import_react7.useState)(c.requireNudge ?? false);
  const [tail, setTail] = (0, import_react7.useState)(c.postComPressTail ?? false);
  const [blockOps, setBlockOps] = (0, import_react7.useState)(c.blockOps ?? false);
  const [maxUnitChars, setMaxUnitChars] = (0, import_react7.useState)(value.fold?.maxUnitChars ?? 4e4);
  const [maxBatch, setMaxBatch] = (0, import_react7.useState)(value.fold?.maxBatchTokens ?? 1e5);
  const [fillsGaps, setFillsGaps] = (0, import_react7.useState)(value.fold?.engineFillsGaps ?? false);
  const [recallMax, setRecallMax] = (0, import_react7.useState)(value.recall?.maxTokens ?? 8e3);
  const [maxDepth, setMaxDepth] = (0, import_react7.useState)(value.nesting?.maxDepth ?? 1);
  const [everyTurn, setEveryTurn] = (0, import_react7.useState)(value.state?.everyTurn ?? false);
  const [message, setMessage] = (0, import_react7.useState)("");
  const [busy, setBusy] = (0, import_react7.useState)(false);
  const save = async () => {
    if (settings === void 0) {
      setMessage(t("settings.notWritable"));
      return;
    }
    setBusy(true);
    try {
      const current = snapshot?.value ?? {};
      const read = (path) => path.reduce((node, key) => node === null || node === void 0 ? void 0 : node[key], current);
      const same = (a, b) => Array.isArray(a) || Array.isArray(b) ? JSON.stringify(a ?? []) === JSON.stringify(b ?? []) : a === b;
      const desired = [
        { path: ["compress", "maxContextLimit"], value: num(band) },
        { path: ["compress", "emergencyThresholdPercent"], value: num(emergency) },
        { path: ["compress", "nudgeGrowthTokens"], value: num(growth) },
        { path: ["compress", "minPressureBenefitTokens"], value: num(minBenefit) },
        { path: ["compress", "requireUsageSampleForPressure"], value: Boolean(guard) },
        { path: ["compress", "maxEstimateHoldRounds"], value: num(guardRounds) },
        { path: ["compress", "tiers"], value: Boolean(tiers) },
        { path: ["compress", "tierNudgeTokens", "t1"], value: num(t1) },
        { path: ["compress", "tierNudgeTokens", "t2"], value: num(t2) },
        { path: ["compress", "tierNudgeTokens", "t3"], value: num(t3) },
        { path: ["compress", "tier2Trigger"], value: num(tier2Trigger) },
        { path: ["compress", "tier3Trigger"], value: num(tier3Trigger) },
        { path: ["compress", "preserveRecentMessages"], value: num(preserveMsg) },
        { path: ["compress", "preserveRecentTokens"], value: num(preserveTokens) },
        { path: ["compress", "protectedTools"], value: listEntries(protectedTools) },
        { path: ["compress", "protectedLatestTools"], value: listEntries(latestTools) },
        { path: ["compress", "protectedUserPatterns"], value: listEntries(patterns) },
        { path: ["compress", "neverPreserveRecentTools"], value: listEntries(neverPreserve) },
        { path: ["compress", "minCompressRangeChars"], value: num(minChars) },
        { path: ["compress", "minSummaryLength"], value: num(minSummary) },
        { path: ["compress", "maxSummaryLength"], value: num(maxSummary) },
        { path: ["compress", "hardRatio"], value: num(hardRatio) },
        { path: ["compress", "ccr", "enabled"], value: Boolean(ccrOn) },
        { path: ["compress", "ccr", "minToolTokens"], value: num(ccrMin) },
        { path: ["compress", "ccr", "maxHeadChars"], value: num(ccrHead) },
        { path: ["compress", "ccr", "retrieveInlineTokens"], value: num(ccrInline) },
        { path: ["compress", "absorb", "enabled"], value: Boolean(absorbOn) },
        { path: ["compress", "absorb", "minToolTokens"], value: num(absorbMin) },
        { path: ["compress", "absorb", "contextThresholdPct"], value: num(absorbPct) },
        { path: ["compress", "nudgeModelDecided"], value: Boolean(modelDecided) },
        { path: ["compress", "nudgeDecisionMaxTokens"], value: num(decisionTokens) },
        { path: ["compress", "requireNudge"], value: Boolean(requireNudge) },
        { path: ["compress", "postComPressTail"], value: Boolean(tail) },
        { path: ["compress", "blockOps"], value: Boolean(blockOps) },
        { path: ["fold", "maxUnitChars"], value: num(maxUnitChars) },
        { path: ["fold", "maxBatchTokens"], value: num(maxBatch) },
        { path: ["fold", "engineFillsGaps"], value: Boolean(fillsGaps) },
        { path: ["recall", "maxTokens"], value: num(recallMax) },
        { path: ["nesting", "maxDepth"], value: num(maxDepth) },
        { path: ["state", "everyTurn"], value: Boolean(everyTurn) }
      ];
      const ops = desired.filter(({ path, value: value2 }) => !same(read(path), value2));
      if (ops.length === 0) {
        setMessage(t("settings.saved"));
        return;
      }
      const accepted = await settings.mutate(ops.map(({ path, value: value2 }) => ({ op: "set", path, value: value2 })), snapshot?.revision);
      setMessage(accepted === false ? t("settings.saveRejected") : t("settings.saved"));
    } catch (error) {
      setMessage(t("settings.saveFailed", { reason: describeError(error) }));
    } finally {
      setBusy(false);
    }
  };
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "dsh-taskline taskline-settings", children: [
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("header", { className: "taskline-page-header", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "taskline-page-title", children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("h2", { children: t("settings.title") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("small", { className: "taskline-muted", children: t("settings.hint") })
    ] }) }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Section, { title: t("settings.triggers"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.band"), value: band, min: 0.2, max: 1, step: 0.05, onChange: setBand }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("small", { className: "taskline-muted", children: t("settings.escalationDerived") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.emergency"), value: emergency, min: 0.2, max: 1, step: 0.05, onChange: setEmergency }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.growth"), value: growth, min: 0, max: 1e6, step: 5e3, onChange: setGrowth, hint: t("settings.growthHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.minBenefit"), value: minBenefit, min: 0, max: 1e5, step: 1e3, onChange: setMinBenefit, hint: t("settings.minBenefitHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.guard"), checked: guard, onChange: setGuard }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.guardRounds"), value: guardRounds, min: 0, max: 10, step: 1, onChange: setGuardRounds })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Section, { title: t("settings.tiers"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.tiersOn"), checked: tiers, onChange: setTiers }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.t1"), value: t1, min: 0, max: 1e6, step: 5e3, onChange: setT1, hint: t("settings.tierHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.t2"), value: t2, min: 0, max: 1e6, step: 5e3, onChange: setT2, hint: t("settings.tierHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.t3"), value: t3, min: 0, max: 1e6, step: 5e3, onChange: setT3, hint: t("settings.tierHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.tier2Trigger"), value: tier2Trigger, min: 1, max: 1e4, step: 1, onChange: setTier2Trigger }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.tier3Trigger"), value: tier3Trigger, min: 1, max: 1e4, step: 1, onChange: setTier3Trigger })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Section, { title: t("settings.protection"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.preserveMsg"), value: preserveMsg, min: 0, max: 50, step: 1, onChange: setPreserveMsg }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.preserveTokens"), value: preserveTokens, min: 0, max: 1e5, step: 500, onChange: setPreserveTokens }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(ListField, { label: t("settings.protectedTools"), value: protectedTools, onChange: setProtectedTools, hint: t("settings.listHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(ListField, { label: t("settings.latestTools"), value: latestTools, onChange: setLatestTools, hint: t("settings.listHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(ListField, { label: t("settings.patterns"), value: patterns, onChange: setPatterns, hint: t("settings.listHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(ListField, { label: t("settings.neverPreserve"), value: neverPreserve, onChange: setNeverPreserve, hint: t("settings.listHint") })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Section, { title: t("settings.validation"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.minChars"), value: minChars, min: 0, max: 2e5, step: 500, onChange: setMinChars }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.minSummary"), value: minSummary, min: 0, max: 5e3, step: 10, onChange: setMinSummary }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.maxSummary"), value: maxSummary, min: 100, max: 1e5, step: 1e3, onChange: setMaxSummary }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.hard"), value: hardRatio, min: 0.2, max: 1, step: 0.05, onChange: setHardRatio })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Section, { title: t("settings.toolResults"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.ccrOn"), checked: ccrOn, onChange: setCcrOn }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.ccrMin"), value: ccrMin, min: 0, max: 1e5, step: 500, onChange: setCcrMin }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.ccrHead"), value: ccrHead, min: 0, max: 2e3, step: 16, onChange: setCcrHead }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.ccrInline"), value: ccrInline, min: 500, max: 1e5, step: 500, onChange: setCcrInline }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.absorbOn"), checked: absorbOn, onChange: setAbsorbOn }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.absorbMin"), value: absorbMin, min: 0, max: 1e5, step: 500, onChange: setAbsorbMin }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.absorbPct"), value: absorbPct, min: 0, max: 1, step: 0.05, onChange: setAbsorbPct })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Section, { title: t("settings.modelFace"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.modelDecided"), checked: modelDecided, onChange: setModelDecided }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.decisionTokens"), value: decisionTokens, min: 50, max: 2e3, step: 50, onChange: setDecisionTokens }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.requireNudge"), checked: requireNudge, onChange: setRequireNudge }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.tail"), checked: tail, onChange: setTail }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.blockOps"), checked: blockOps, onChange: setBlockOps })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Section, { title: t("settings.fold"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.maxUnitChars"), value: maxUnitChars, min: 5e3, max: 2e5, step: 1e3, onChange: setMaxUnitChars, hint: t("settings.maxUnitCharsHint") }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.maxBatch"), value: maxBatch, min: 2e3, max: 5e5, step: 5e3, onChange: setMaxBatch }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.fillsGaps"), checked: fillsGaps, onChange: setFillsGaps })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(Section, { title: t("settings.recall"), children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.recallMax"), value: recallMax, min: 500, max: 5e4, step: 500, onChange: setRecallMax }) }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)(Section, { title: t("settings.tasks"), children: [
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(NumberField, { label: t("settings.maxDepth"), value: maxDepth, min: 0, max: 5, step: 1, onChange: setMaxDepth }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(SwitchControl, { label: t("settings.everyTurn"), checked: everyTurn, onChange: setEveryTurn })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime7.jsxs)("div", { className: "taskline-save-actions", children: [
      message.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("span", { className: message === t("settings.saved") ? "taskline-muted" : "taskline-error", role: "status", children: message }),
      /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(import_dsh_client_ui_primitives7.Button, { variant: "primary", size: "sm", disabled: busy, onClick: save, children: t("settings.save") })
    ] })
  ] });
}

// packages/dsh-taskline-ui/src/client/timeline.css.js
var CSS = [
  ".dsh-taskline{--taskline-border:var(--dsw-alias-border-l2);--taskline-line:var(--dsw-alias-border-l2);--taskline-status:var(--dsw-alias-label-secondary);box-sizing:border-box;height:100%;overflow:auto;padding:16px;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size,13px);line-height:1.5;overflow-wrap:anywhere}",
  ".dsh-taskline *{box-sizing:border-box}",
  ":is(.dsh-taskline,.taskline-dock) [data-status=done]{--taskline-status:var(--dsw-alias-state-success-primary)}",
  ":is(.dsh-taskline,.taskline-dock) [data-status=retired]{--taskline-status:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}",
  ":is(.dsh-taskline,.taskline-dock) [data-status=active]{--taskline-status:var(--dsw-alias-state-business-primary,var(--dsw-alias-link))}",
  ":is(.dsh-taskline,.taskline-dock) [data-status=blocked]{--taskline-status:var(--dsw-alias-state-warn-primary)}",
  ":is(.dsh-taskline,.taskline-dock) :is([data-status=paused],[data-status=pending]){--taskline-status:var(--dsw-alias-label-secondary)}",
  ".dsh-taskline :is(h1,h2,h3,h4){font:inherit;font-weight:500;margin:0}",
  ".dsh-taskline p{margin:8px 0}",
  ".dsh-taskline button,.dsh-taskline select,.dsh-taskline input,.dsh-taskline textarea{font:inherit;color:inherit}",
  ".dsh-taskline button,.taskline-dock button{cursor:pointer}",
  ".dsh-taskline :is(button,select,input,textarea,summary),.taskline-dock-action{transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease}",
  ".dsh-taskline details>summary{cursor:pointer}",
  ".dsh-taskline button:disabled{cursor:default;opacity:.5}",
  ".taskline-muted{font-size:.85em;color:var(--dsw-alias-label-secondary)}",
  ".taskline-error,.taskline-notice{font-size:.9em;padding:10px 12px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:var(--dsw-radius-md);background:color-mix(in srgb,currentColor 5%,transparent)}",
  ".taskline-error{color:var(--dsw-alias-state-error-primary)}",
  ".taskline-notice{color:var(--dsw-alias-label-secondary)}",
  ".taskline-panel-header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-bottom:16px}",
  ".taskline-panel-header strong,.taskline-panel-header small{display:block}",
  ".taskline-panel-header small{margin-top:2px;font-size:.85em;color:var(--dsw-alias-label-secondary)}",
  ".taskline-tabs{display:flex;border-bottom:0.5px solid var(--dsw-alias-border-l1);gap:20px;margin-bottom:20px}",
  ".taskline-tabs>button{display:flex;align-items:center;gap:6px;position:relative;border:0;background:none;color:var(--dsw-alias-label-secondary);padding:10px 0 12px;font-weight:500}",
  ".taskline-tabs>button[aria-selected=true]{color:var(--dsw-alias-link)}",
  ".taskline-tabs>button[aria-selected=true]:after{content:'';position:absolute;height:2px;inset-inline:0;bottom:-1px;background:currentColor;border-radius:2px}",
  ".taskline-tab-count{font-size:.85em;line-height:1;padding:3px 5px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);border-radius:5px;font-variant-numeric:tabular-nums}",
  ".taskline-overview{border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);padding:14px 16px;background:color-mix(in srgb,var(--taskline-status) 3%,var(--dsw-alias-bg-base))}",
  ".taskline-overview-title{display:flex;justify-content:space-between;align-items:start;gap:12px;margin-bottom:16px}",
  ".taskline-overview-title>strong{font-size:.95em;font-weight:500;line-height:1.4}",
  ".taskline-overall{display:flex;align-items:center;gap:14px}",
  ".taskline-overall strong{font-size:28px;font-weight:500;font-variant-numeric:tabular-nums;line-height:1.2;letter-spacing:-.03em}",
  ".taskline-overall strong>span{font-size:16px;margin-inline-start:1px;color:var(--dsw-alias-label-secondary)}",
  ".taskline-progress{height:6px;min-width:0;flex:1;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l1);border-radius:8px;overflow:hidden}",
  ".taskline-progress>span{position:relative;display:block;height:100%;background:var(--taskline-status);border-radius:inherit;transition:width 320ms cubic-bezier(.2,.8,.2,1),background-color 180ms ease}",
  ".taskline-progress[data-segmented]{position:relative;display:flex;isolation:isolate}",
  ".taskline-progress[data-segmented]>[data-part]{flex:none;min-width:0;border-radius:0;overflow:hidden;transition:width 320ms cubic-bezier(.2,.8,.2,1),filter 120ms ease,box-shadow 120ms ease}",
  ".taskline-progress[data-segmented]>[data-part=done]{background:var(--dsw-alias-state-success-primary)}",
  ".taskline-progress[data-segmented]>[data-part=active]{background:var(--dsw-alias-state-business-primary,var(--dsw-alias-link))}",
  ".taskline-progress[data-segmented]>[data-part=pending]{background:var(--dsw-alias-bg-base)}",
  ".taskline-progress[data-segmented]>[data-part=blocked]{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--dsw-alias-label-secondary) 22%,var(--dsw-alias-bg-base)) 0 3px,var(--dsw-alias-bg-base) 3px 6px)}",
  ".taskline-progress[data-segmented]>[data-part=done]{border-start-start-radius:inherit;border-end-start-radius:inherit}",
  ".taskline-progress[data-segmented]>:is([data-part=blocked],[data-part=active],[data-tip=true]){border-start-end-radius:inherit;border-end-end-radius:inherit}",
  ".taskline-overall .taskline-progress{height:8px}",
  ":is(.taskline-overview,.taskline-dock) .taskline-progress>[data-flow=true]:after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 15%,color-mix(in srgb,var(--dsw-alias-bg-base) 35%,transparent) 50%,transparent 85%);transform:translateX(-100%);animation:taskline-flow 3s linear infinite}",
  "@keyframes taskline-flow{to{transform:translateX(100%)}}",
  ".taskline-task-stats{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;margin-top:12px;font-size:.85em;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}",
  ".taskline-tasks,.taskline-tasks ul{list-style:none;padding:0;margin:0}",
  ".taskline-tasks{padding-bottom:4px}",
  ".taskline-tasks ul{margin-inline-start:11px;padding-inline-start:12px;border-inline-start:1px solid var(--dsw-alias-border-l2)}",
  ".taskline-tasks ul>li{position:relative}",
  ".taskline-tasks ul>li:before{content:'';position:absolute;inset-inline-start:-12px;top:26px;width:12px;border-block-start:1px solid var(--dsw-alias-border-l2);pointer-events:none}",
  ".taskline-task{display:flex;align-items:center;gap:6px;min-height:52px;border-radius:var(--dsw-radius-md);padding:4px}",
  ".taskline-task[data-selected=true]{background:var(--dsw-alias-bg-layer-1)}",
  ".taskline-disclosure,.taskline-leaf{width:20px;height:28px;flex:none;display:flex;align-items:center;justify-content:center;border:0;background:none;padding:0;color:var(--dsw-alias-label-secondary)}",
  ".taskline-caret{display:flex;transition:transform .16s ease}",
  ".taskline-caret[data-expanded=true]{transform:rotate(90deg)}",
  ".taskline-status-dot{width:6px;height:6px;border:1px solid currentColor;border-radius:50%;corner-shape:round}",
  ".taskline-leaf{color:var(--taskline-status)}",
  ".taskline-leaf[data-status=active] .taskline-status-dot{background:currentColor}",
  ".taskline-task-title{min-width:0;flex:1;text-align:start;border:0;background:none;padding:4px 0}",
  ".taskline-task-title>span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".taskline-task-title>small{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:.85em;margin-top:4px}",
  ".taskline-task-title small>[data-tone]{flex:none;font-size:11px;padding:0 6px;line-height:16px}",
  ".taskline-card-more{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:32px;border:0;border-top:1px solid var(--dsw-alias-border-l1);background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:12px;cursor:pointer}",
  ".taskline-card-more:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}",
  ".taskline-tool-update details>summary{list-style:none;display:flex;align-items:center;gap:6px;width:100%;min-height:32px;padding:6px 14px;color:var(--dsw-alias-label-secondary);font-size:12px;cursor:pointer}",
  ".taskline-tool-update details>summary::-webkit-details-marker{display:none}",
  ".taskline-tool-update details>summary:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}",
  ".taskline-overview+.taskline-empty,.taskline-empty+.taskline-group,.taskline-empty+.taskline-tasks{margin-top:12px}",
  ".taskline-group{margin-top:12px}",
  ".taskline-group .taskline-group{margin-top:4px}",
  ".taskline-count{display:inline-block;font-size:.85em;line-height:1;padding:3px 7px;border:1px solid var(--dsw-alias-border-l1);border-radius:999px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}",
  ".taskline-search{display:flex;width:100%;margin:0 0 12px}",
  ".taskline-search input{width:100%;min-width:0}",
  ".taskline-more-row{list-style:none}",
  ".taskline-more-row .taskline-more{width:100%;justify-content:center;color:var(--dsw-alias-label-secondary)}",
  ".taskline-group .taskline-group-meta{font-size:.85em;white-space:nowrap;font-variant-numeric:tabular-nums;margin-inline-start:10px;padding-inline-start:10px;border-inline-start:1px solid var(--dsw-alias-border-l1);color:var(--dsw-alias-label-tertiary)}",
  ".taskline-group-body{margin-top:4px;padding-inline-start:10px;border-inline-start:1px solid var(--dsw-alias-border-l2)}",
  ".taskline-group>summary::-webkit-details-marker{display:none}",
  ".taskline-group[open]>summary::before{transform:rotate(90deg)}",
  ".taskline-fold-total{margin-bottom:4px}",
  ".taskline-annotation-list>.taskline-older{padding:0;border:0}",
  ".taskline-annotation.taskline-annotation-compact{border:0;background:none;padding:0}",
  ".taskline-annotation-compact>.taskline-report-link{min-height:40px;padding:6px 10px;border-radius:var(--dsw-radius-md)}",
  ".taskline-annotation-compact>.taskline-report-link:hover{background:var(--dsw-alias-interactive-bg-hover)}",
  ".taskline-annotation-compact>.taskline-report-link>strong{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".taskline-fold-body{padding:2px 8px 8px 14px;border-inline-start:1px solid var(--dsw-alias-border-l2);margin:0 0 6px 6px}",
  ".taskline-older{margin-top:12px}",
  ".taskline-older>summary{cursor:pointer;color:var(--dsw-alias-label-secondary);font-size:.9em;padding:6px 8px;border-radius:var(--dsw-radius-md);list-style:none;display:flex;align-items:center;gap:6px}",
  ".taskline-older>summary::-webkit-details-marker{display:none}",
  ".taskline-older>summary:hover,.taskline-issues>summary:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}",
  ".taskline-issues>summary{list-style:none;border-radius:var(--dsw-radius-md);padding:4px 8px;margin:-4px -8px 0}",
  ".taskline-older[open]>summary{margin-bottom:4px}",
  ".taskline-fold-badge{flex:none;font-size:11px;padding:0 6px;line-height:16px;border-radius:4px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,currentColor 8%,transparent)}",
  ".taskline-fold-badge[data-partial=true]{color:var(--dsw-alias-state-warn-primary)}",
  ".taskline-fold-rebill{flex:none;font-size:11px;padding:0 6px;line-height:16px;border-radius:4px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);background:color-mix(in srgb,currentColor 8%,transparent);cursor:help}",
  ".taskline-task-note{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".taskline-task-id{font-size:.85em;font-family:var(--dsw-font-family-mono,monospace);color:var(--dsw-alias-label-secondary);flex:none}",
  ".taskline-task .taskline-progress{flex:none;width:40px;height:4px}",
  ".taskline-percent{font-size:.85em;font-variant-numeric:tabular-nums;min-width:8ch;flex:none;text-align:end;color:var(--dsw-alias-label-secondary)}",
  ".taskline-task[data-closed=true]>.taskline-task-title>span{color:var(--dsw-alias-label-secondary)}",
  ".taskline-empty{padding:24px 16px;text-align:center;border:1px dashed var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-secondary)}",
  ".taskline-detail-header{display:flex;align-items:center;gap:8px;margin:0 0 12px}",
  ".taskline-detail-header>h2{flex:1;min-width:0;font-size:1.05em;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".dsh-taskline .taskline-icon-button{display:inline-flex;align-items:center;justify-content:center;flex:none;width:30px!important;height:30px!important;padding:5px!important;border:0;background:transparent;border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-secondary)}",
  ".taskline-tool-update .taskline-card-open{display:inline-flex;align-items:center;justify-content:center;flex:none;width:24px!important;height:24px!important;padding:4px!important;border:0;border-radius:var(--dsw-radius-sm);color:var(--dsw-alias-label-tertiary)}",
  ".dsh-taskline[data-detail]{display:flex;flex-direction:column;overflow:hidden}",
  ".dsh-taskline[data-detail]>.taskline-panel-header,.dsh-taskline[data-detail]>.taskline-tabs{flex:none}",
  ".taskline-detail-page{display:flex;flex-direction:column;flex:1;min-height:0}",
  ".taskline-detail-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 2px 12px}",
  ".taskline-detail-actions{flex:none;padding-top:12px;border-top:1px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}",
  ".taskline-task-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9em),1fr));gap:8px;width:100%;margin:0 0 16px}",
  ".taskline-task-metrics>div{display:grid;align-content:start;gap:6px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1)}",
  ".taskline-task-metrics dt{display:flex;align-items:center;gap:2px;color:var(--dsw-alias-label-secondary);font-size:.8em}",
  ".taskline-task-metrics dd{margin:0;font-size:1.1em;font-weight:500;line-height:1.35;font-variant-numeric:tabular-nums}",
  ".taskline-annotations{margin-top:20px;padding-top:16px;border-top:1px solid var(--dsw-alias-border-l1)}",
  ".taskline-annotations>h3{margin-bottom:12px;font-weight:500}",
  ".taskline-annotation-list{list-style:none!important;padding:0!important;margin:0!important;display:grid;gap:12px}",
  ".taskline-annotation{padding:12px;border:1px solid var(--taskline-border);border-radius:var(--dsw-radius-md)}",
  // Focus follows the DSH Input: the wrapper's border colour changes, the control draws no ring.
  ".taskline-annotation-editor:focus-within{border-color:var(--dsw-alias-state-business-primary)}",
  ".taskline-annotation-editor textarea:focus,.taskline-annotation-editor textarea:focus-visible{outline:none}",
  ".taskline-annotation-heading{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;font-size:.85em}",
  ".taskline-annotation-heading strong{font-weight:500}",
  ".taskline-annotation-heading time{flex:1;color:var(--dsw-alias-label-secondary);font-size:.9em;font-variant-numeric:tabular-nums}",
  ".taskline-annotation-heading [data-tone]{font-size:11px;white-space:nowrap}",
  ".taskline-annotation-body{margin-top:8px;font-size:.92em;line-height:1.6;white-space:pre-wrap;overflow-wrap:anywhere;max-height:260px;overflow:auto}",
  ".taskline-annotation-editor{display:grid;gap:8px;margin:0 0 10px;padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1)}",
  ".taskline-annotation-editor>label{font-size:.85em;color:var(--dsw-alias-label-secondary)}",
  ".taskline-annotation-editor textarea{width:100%;min-height:64px;max-height:min(24vh,180px);resize:vertical;border:0;border-radius:var(--dsw-radius-md);background:transparent;padding:6px 0;line-height:1.5}",
  ".taskline-annotation-editor>div{display:flex;justify-content:flex-end;gap:8px}",
  ".taskline-task-controls{display:grid;gap:8px;font-size:.9em}",
  ".taskline-task-controls>.taskline-task-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(0,1fr));gap:8px}",
  ".dsh-taskline .taskline-task-action{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;height:auto;min-height:36px;padding:6px 8px;font-size:.92em;line-height:1.35;text-align:center;border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-primary);box-shadow:inset 0 0 0 var(--dsh-hairline-width,1px) var(--dsw-alias-border-l3);background:transparent}",
  ".dsh-taskline .taskline-task-action:hover:not(:disabled){background:var(--dsw-alias-interactive-bg-hover)}",
  ".dsh-taskline .taskline-task-action:active:not(:disabled){background:var(--dsw-alias-interactive-bg-active)}",
  ".dsh-taskline .taskline-task-action[data-action=pause] svg,.dsh-taskline .taskline-task-action[data-action=blocked] svg{color:var(--dsw-alias-state-warn-primary)}",
  ".dsh-taskline .taskline-task-action:is([data-action=resume],[data-action=done]) svg{color:var(--dsw-alias-state-success-primary)}",
  ".dsh-taskline .taskline-task-action[data-action=start] svg{color:var(--dsw-alias-state-business-primary,var(--dsw-alias-link))}",
  ".dsh-taskline .taskline-task-action[data-danger=true]{color:var(--dsw-alias-state-error-primary)}",
  ".taskline-details{margin-top:12px;padding-top:8px;border-top:1px solid var(--dsw-alias-border-l1)}",
  ".taskline-details .taskline-heading{margin:4px 0 8px}",
  ".taskline-report-link{display:flex;align-items:center;gap:10px;width:100%;text-align:start;background:none;border:0;border-radius:var(--dsw-radius-md);padding:8px;min-height:36px}",
  ".taskline-report-link>span:not(.taskline-level-dot){overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".taskline-report-link time{flex:none;font-size:.8em;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}",
  ".taskline-report-meta{display:flex;flex-wrap:wrap;gap:6px 16px;color:var(--dsw-alias-label-secondary);font-size:.8em}",
  ".taskline-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;margin:16px 0 8px;font-weight:500}",
  ".taskline-folds>.taskline-heading:first-child{margin-top:0}",
  ".taskline-fold-summary{padding:12px;border:1px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);margin-top:8px;white-space:pre-wrap;line-height:1.6;max-height:260px;overflow:auto;font-size:.92em}",
  ".taskline-dock{box-sizing:border-box;width:calc(100% - 2 * var(--dsh-composer-side-clearance) - 4 * var(--dsh-composer-dock-inset));margin:0 auto;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}",
  ".taskline-dock *{box-sizing:border-box}",
  ".taskline-dock-bar{display:flex;align-items:center;gap:10px;max-width:calc(var(--dsh-composer-card-max-width) - 4 * var(--dsh-composer-dock-inset));height:36px;margin:0 auto;padding:4px 5px 4px 12px}",
  ".taskline-dock-bar{position:relative;isolation:isolate;--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);box-shadow:var(--dsw-elevation-panel)}",
  ".taskline-dock-bar:before{content:'';position:absolute;z-index:-1;inset:0;border-radius:inherit;background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);pointer-events:none}",
  ".taskline-dock-bar{cursor:pointer;user-select:none}",
  ".taskline-dock-highlight{position:absolute;z-index:-1;inset:0;border-radius:inherit;background:var(--dsw-alias-interactive-bg-hover);opacity:0;transition:opacity 120ms ease;pointer-events:none}",
  ".taskline-dock-bar:active>.taskline-dock-highlight{opacity:1;background:var(--dsw-alias-interactive-bg-active)}",
  ".taskline-dock-title{flex:0 1 auto;min-width:0;max-width:min(30%,18ch);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}",
  ".taskline-dock .taskline-progress{flex:1;min-width:24px;height:8px}",
  ".taskline-dock-percent{flex:none;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}",
  ".taskline-dock-action{display:inline-flex;align-items:center;justify-content:center;flex:none;width:28px!important;height:28px!important;padding:0!important;border:0!important;background:transparent!important;border-radius:999px;corner-shape:round;color:var(--dsw-alias-label-secondary);transition:background-color 120ms ease,color 120ms ease}",
  ".taskline-tool-update{container-type:inline-size;container-name:taskline-card;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size,13px);line-height:1.5}",
  ".taskline-tool-update *{box-sizing:border-box}",
  ".taskline-tool-summary{display:flex;align-items:center;gap:8px;min-width:0;margin-inline-start:8px;color:var(--dsw-alias-label-secondary)}",
  ".taskline-tool-summary>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".taskline-tool-summary .taskline-tool-sep{flex:none;color:var(--dsw-alias-label-tertiary)}",
  ".taskline-issues{margin:0 0 12px}",
  ".taskline-units{margin-top:8px;padding-inline-start:12px;border-inline-start:1px solid var(--dsw-alias-border-l2)}",
  ".taskline-unit-row{cursor:default;min-height:28px;padding:3px 6px}",
  ".taskline-level-dot{display:inline-block;width:6px;height:6px;flex:none;border-radius:50%;corner-shape:round;background:var(--taskline-status,var(--dsw-alias-label-secondary))}",
  ".taskline-issues>summary{cursor:pointer;color:var(--dsw-alias-label-secondary)}",
  ".taskline-issues ul{margin-top:8px}",
  ".taskline-tool-summary>span:last-child{flex:none;font-variant-numeric:tabular-nums;white-space:nowrap}",
  ".taskline-task-card{margin:6px 0 12px 22px;border:1px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-specific-sidebar-fill);overflow:hidden;padding-top:12px}",
  ".taskline-card-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-inline:14px}",
  ".taskline-card-heading>strong{display:flex;align-items:center;gap:6px;min-width:0;font-size:13px;font-weight:500}",
  ".taskline-card-heading>strong>svg{flex:none;color:var(--dsw-alias-label-secondary)}",
  ".taskline-card-heading>strong>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".taskline-card-progress{display:flex;align-items:baseline;gap:8px;flex:none;font-variant-numeric:tabular-nums;white-space:nowrap}",
  ".taskline-card-progress>strong{font-size:20px;line-height:24px;font-weight:500;color:var(--dsw-alias-label-secondary)}",
  ".taskline-card-progress>strong:last-child{color:var(--dsw-alias-label-primary)}",
  ".taskline-card-progress>strong>span{font-size:13px;color:var(--dsw-alias-label-secondary)}",
  ".taskline-card-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 14px 10px;font-size:12px;line-height:18px;color:var(--dsw-alias-label-secondary)}",
  ".taskline-card-meta>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".taskline-card-meta>span:last-child{flex:none;white-space:nowrap;font-variant-numeric:tabular-nums}",
  ".taskline-card-tasks{list-style:none;margin:0;padding:4px 8px 6px;border-top:1px solid var(--dsw-alias-border-l1)}",
  ".taskline-card-tasks>li+li{border-top:1px solid var(--dsw-alias-border-l1)}",
  ".taskline-card-task{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:5px 6px;border:0;border-radius:6px;background:none;color:var(--dsw-alias-label-primary);font:inherit;text-align:start;cursor:pointer;transition:background-color 120ms ease}",
  ".taskline-card-status{display:flex;align-items:center;justify-content:center;flex:none;width:14px;color:var(--dsw-alias-label-secondary)}",
  ".taskline-card-task[data-status=done] .taskline-card-status{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 70%,var(--dsw-alias-label-primary))}",
  ".taskline-card-task[data-status=active] .taskline-card-status{color:var(--dsw-alias-state-business-primary)}",
  ".taskline-card-task[data-status=blocked] .taskline-card-status{color:var(--dsw-alias-state-warn-primary)}",
  ".taskline-card-task-copy{display:flex;align-items:baseline;gap:8px;flex:1;min-width:0;overflow:hidden}",
  ".taskline-card-task-copy>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}",
  ".taskline-card-task-copy>span:first-child{flex:none;max-width:55%;font-size:12px}",
  ".taskline-card-task-copy>span:last-child{min-width:0;flex:1;font-size:12px;color:var(--dsw-alias-label-secondary)}",
  ".taskline-card-task-progress{display:flex;align-items:center;gap:5px;flex:none;white-space:nowrap;font-size:12px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}",
  ".taskline-card-task-progress>span:last-child{color:var(--dsw-alias-label-primary)}",
  ".taskline-card-state{flex:none;font-size:11px;color:var(--dsw-alias-label-secondary);white-space:nowrap}",
  ".taskline-card-task[data-status=blocked] .taskline-card-state{padding:0 4px;border-radius:4px;background:var(--dsw-alias-state-warn-tertiary);color:var(--dsw-alias-label-primary)}",
  ".taskline-card-raw{margin:6px 14px 12px;max-height:240px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:12px}",
  ".taskline-card-failure{margin:6px 14px 12px;max-height:240px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:12px;color:var(--dsw-alias-state-error-primary)}",
  "@container taskline-card (max-width:600px){.taskline-task-card{margin-inline-start:0}.taskline-card-heading{gap:8px;padding-inline:12px}.taskline-card-heading>strong{font-size:12px}.taskline-card-progress{gap:5px}.taskline-card-progress>strong{font-size:18px}.taskline-card-meta{margin-inline:12px;font-size:10px}.taskline-card-task{gap:6px}.taskline-card-task-copy{gap:6px}.taskline-card-task-copy>span:first-child{font-size:11px}.taskline-card-task-copy>span:last-child,.taskline-card-task-progress{font-size:10px}}",
  ".taskline-settings{container-type:inline-size;height:auto;overflow:visible;padding:0 0 24px}",
  ".taskline-page-header{margin-block:0 16px}",
  ".taskline-page-title{display:flex;align-items:center;gap:12px;flex-wrap:wrap;min-width:0}",
  ".taskline-settings h2{font-size:16px;font-weight:500;margin:0}",
  ".taskline-settings h3{font-size:14px;font-weight:500;margin:0 0 12px}",
  ".taskline-settings-section{padding-block:20px;border-top:1px solid var(--dsw-alias-border-l1)}",
  ".taskline-settings-section>h2{margin-block-end:16px}",
  ".taskline-save-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-inline-start:auto}",
  ".taskline-config-controls{display:flex;align-items:start;gap:24px 40px;flex-wrap:wrap}",
  ".taskline-setting,.taskline-switch-control{display:grid;gap:6px;font-size:.9em;min-width:0}",
  ".taskline-setting-label{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary)}",
  ".taskline-switch-row{display:flex;align-items:center;min-height:max(34px,calc(1.5em + 14px))}",
  ".taskline-setting-hint{max-width:46ch;line-height:1.45}",
  ".taskline-request-hint{margin:0;display:flex;flex-direction:column;gap:2px;font-size:.9em}",
  ".taskline-request-hint-detail{color:var(--dsw-alias-label-tertiary)}",
  ".dsh-taskline .taskline-setting input[type=number]{width:120px;font-variant-numeric:tabular-nums}",
  "@media (hover: hover) {",
  "  .taskline-card-task:hover{background:var(--dsw-alias-interactive-bg-hover)}",
  "  .taskline-dock-bar:hover>.taskline-dock-highlight{opacity:1}",
  "  .taskline-dock .taskline-dock-action:hover{background:var(--dsw-alias-interactive-bg-hover)!important;color:var(--dsw-alias-label-primary)}",
  "  .taskline-task:hover{background:var(--dsw-alias-interactive-bg-hover)}",
  "  .taskline-report-link:hover{background:var(--dsw-alias-interactive-bg-hover)}",
  "}"
];
function installStyles() {
  if (typeof document === "undefined") return;
  if (document.querySelector("style[data-taskline]") !== null) return;
  const style = document.createElement("style");
  style.dataset.taskline = "1";
  style.textContent = CSS.join("\n");
  document.head.append(style);
}

// packages/dsh-taskline-ui/src/client/ToolCard.jsx
var import_dsh_client_ui_primitives8 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_react8 = require("react");
var import_jsx_runtime8 = require("react/jsx-runtime");
var TOOL_NAMES = ["task_tree", "task_tasks", "task_read", "compress", "recall"];
var label2 = (name, t) => t(`card.${name}`) ?? name;
function parse(block) {
  const text = Array.isArray(block?.content) ? block.content.filter((part) => part?.type === "text").map((part) => part.text).join("") : "";
  try {
    return JSON.parse(text);
  } catch {
    return void 0;
  }
}
function argsOf(block) {
  const raw = block?.args ?? block?.arguments ?? block?.input ?? block?.params ?? block?.parameters ?? {};
  if (typeof raw !== "string") return raw ?? {};
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}
function describePatches(patches, result, t) {
  const patchesById = /* @__PURE__ */ new Map();
  for (const patch of patches) {
    if (patch !== null && typeof patch === "object" && patch.id !== void 0) patchesById.set(patch.id, patch);
  }
  const taskById = new Map((Array.isArray(result?.tasks) ? result.tasks : []).map((task) => [task.id, task]));
  const verbs = [];
  const names = [];
  const named = /* @__PURE__ */ new Set();
  const push = (verb, name, key = name) => {
    verbs.push(verb);
    if (!named.has(key)) {
      named.add(key);
      names.push(name);
    }
  };
  const changes = Array.isArray(result?.changes) && result.changes.length > 0 ? result.changes : Array.isArray(result?.applied) ? result.applied.map((entry) => {
    const [op, id] = String(entry).split(":");
    return { op, id };
  }) : null;
  if (changes !== null) {
    for (const change of changes) {
      const { op, id } = change;
      const task = taskById.get(id);
      const patch = patchesById.get(id);
      const fields = Array.isArray(change.fields) ? change.fields : [];
      if (op === "create") push(t(task?.parentTaskId ? "verb.createChild" : "verb.create"), task?.title ?? patch?.title ?? id, id);
      else if (op === "reopen") push(t("verb.reopen"), task?.title ?? id, id);
      else if (op === "close") push(t(change.status === "retired" || task?.status === "retired" ? "verb.retire" : "verb.close"), task?.title ?? id, id);
      else if (fields.length === 1 && fields[0] === "note") push(t("verb.note"), task?.title ?? id, id);
      else if (fields.includes("title") && !fields.includes("status") && !fields.includes("note")) push(t("verb.rename"), task?.title ?? id, id);
      else if (fields.includes("start")) push(t("verb.start"), task?.title ?? id, id);
      else if (fields.includes("status")) push(t(task?.status === "paused" ? "verb.pause" : task?.status === "blocked" ? "verb.block" : task?.status === "active" ? "verb.resume" : task?.status === "pending" ? "verb.unstart" : "verb.update"), task?.title ?? id, id);
      else push(t("verb.update"), task?.title ?? id, id);
    }
  } else {
    for (const patch of patches) {
      if (patch === null || typeof patch !== "object") continue;
      const task = patch.id === void 0 ? void 0 : taskById.get(patch.id);
      if (patch.id === void 0 && typeof patch.title === "string") push(t(patch.parentTaskId ? "verb.createChild" : "verb.create"), patch.title);
      else if (patch.id !== void 0) {
        if (patch.status !== void 0) push(t(patch.status === "active" ? "verb.reopen" : patch.status === "retired" ? "verb.retire" : `verb.${patch.status === "done" ? "close" : patch.status}`), task?.title ?? patch.title ?? patch.id);
        else if (patch.note !== void 0) push(t("verb.note"), task?.title ?? patch.id);
        else if (typeof patch.title === "string") push(t("verb.rename"), patch.title);
        else push(t("verb.update"), task?.title ?? patch.id);
      }
    }
  }
  if (verbs.length === 0 && taskById.size > 0 && changes === null) {
    return { title: t("card.task_tasks"), names: [...taskById.values()].slice(0, 3).map((task) => task.title) };
  }
  if (verbs.length === 0) return null;
  const unique = [...new Set(verbs)];
  const head = names[0] ?? "";
  const suffix = names.length > 1 ? ` ${t("card.andMore", { count: names.length })}` : "";
  return {
    title: unique.length === 1 ? `${unique[0]}${head ? `${t("verb.colon")}${head}` : ""}` : unique.join(t("verb.separator")),
    names: names.filter(Boolean),
    suffix
  };
}
function describe(name, args, result, t) {
  if (name === "task_tasks") {
    const described = describePatches(Array.isArray(args?.patches) ? args.patches : [], result, t);
    if (described === null) return { title: t("card.task_tasks"), summary: null };
    const listed = described.names.slice(0, 3).join(t("verb.separator"));
    return { title: described.title, summary: described.title.includes(t("verb.colon")) ? described.names.length > 1 ? t("card.andMore", { count: described.names.length }) : "" : `${listed}${described.suffix ?? ""}` };
  }
  if (name === "compress") {
    const folded = Array.isArray(result?.folded) ? result.folded : [];
    const before = folded.reduce((total, entry) => total + (entry.tokens ?? 0), 0);
    const after = folded.reduce((total, entry) => total + (entry.afterTokens ?? 0), 0);
    const names = folded.map((entry) => entry.title).filter(Boolean);
    return {
      title: folded.length === 0 ? t("card.compress") : t("card.foldUnits", { count: folded.length }),
      summary: `${names.slice(0, 2).join("\uFF1B") || (args?.units ?? []).map((entry) => entry?.unitId).join("\uFF1B")} \xB7 ${formatTokens(before)} \u2192 ${formatTokens(after)} tokens`
    };
  }
  if (name === "recall") {
    return { title: result?.passages?.length > 1 ? t("card.recallPassages", { count: result.passages.length }) : t("card.recall"), summary: `${result?.unitId ?? args?.unitId ?? ""}${args?.query ? t("card.query", { query: args.query }) : ""}` };
  }
  if (name === "task_read" || name === "task_tree") {
    const units = Array.isArray(result?.units) ? result.units.length + (result.unitsOmitted ?? 0) + (Array.isArray(result?.refoldGroups) ? result.refoldGroups.length : 0) : 0;
    return { title: label2(name, t), summary: name === "task_read" ? t("card.readSummary", { tasks: result?.tasks?.length ?? 0, units }) : t("card.tasksCount", { count: result?.tasks?.length ?? 0 }) };
  }
  return { title: label2(name, t), summary: null };
}
function rows(name, result, t) {
  if (name === "task_tasks" && Array.isArray(result?.tasks)) {
    return result.tasks.map((task) => ({ key: task.id, status: task.status, title: task.title, note: task.parentTaskId ? t("card.subtask", { id: task.id }) : task.id }));
  }
  if (name === "compress" && Array.isArray(result?.folded)) {
    return result.folded.map((entry) => ({ key: entry.unitId, status: "done", title: entry.title || entry.unitId, note: `${formatTokens(entry.tokens)} \u2192 ${formatTokens(entry.afterTokens)} tokens` }));
  }
  if (name === "task_read" && Array.isArray(result?.units)) {
    return result.units.map((unit) => ({ key: unit.unitId, status: "pending", title: unit.title || unit.unitId, note: `${unit.kind} \xB7 ${formatTokens(unit.tokens)} tokens \xB7 seq ${unit.fromSeq}\u2013${unit.toSeq}` }));
  }
  if (name === "task_tree" && Array.isArray(result?.tasks)) {
    return result.tasks.map((task) => ({ key: task.id, status: task.status, title: task.title, note: task.id }));
  }
  return [];
}
function payloadText(block) {
  const text = Array.isArray(block?.content) ? block.content.filter((part) => part?.type === "text").map((part) => part.text).join("\n") : "";
  return text.length > 0 ? text.slice(0, 2e3) : JSON.stringify(block ?? {}, null, 2).slice(0, 2e3);
}
var CARD_ROWS = 10;
function RowList({ rows: all, t }) {
  const [allShown, setAllShown] = (0, import_react8.useState)(false);
  const rows2 = allShown ? all : all.slice(0, CARD_ROWS);
  const hidden = all.length - rows2.length;
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("ul", { className: "taskline-card-tasks", children: rows2.map((row) => /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("li", { children: /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "taskline-card-task", "data-status": row.status, title: `${row.title}
${statusLabel(row.status, t)}`, children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "taskline-card-status", "aria-hidden": "true", children: row.status === "done" ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.IconCheckOutlineRegular, { size: 14 }) : row.status === "active" ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.IconClockOutlineRegular, { size: 14 }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "taskline-status-dot" }) }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "taskline-card-task-copy", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: row.title }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: row.note })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "taskline-card-state", children: statusLabel(row.status, t) })
    ] }) }, row.key)) }),
    hidden > 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("button", { type: "button", className: "taskline-card-more", onClick: () => {
      setAllShown(true);
    }, children: [
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.IconChevronDownOutlineRegular, { size: 14 }),
      t("card.showAll", { count: all.length })
    ] }) : null
  ] });
}
function ToolCard({ phase, block, useDisclosure, openTree, t }) {
  const { expanded, toggle } = useDisclosure();
  const name = block?.name ?? "task";
  const pending2 = phase !== "result";
  const failed = phase === "result" && block.isError;
  const result = pending2 || failed ? void 0 : parse(block);
  const args = argsOf(block);
  const list = result === void 0 ? [] : rows(name, result, t);
  const focusId = result?.changes?.find((change) => typeof change?.id === "string")?.id ?? (name === "task_tasks" || name === "task_tree" || name === "task_read" ? list[0]?.key : void 0);
  const described = pending2 ? { title: label2(name, t), summary: t("card.pending") } : describe(name, args, result, t);
  const title = failed ? t("card.failed", { title: label2(name, t) }) : described.title;
  const icon = name === "compress" ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.IconCompactOutlineRegular, { size: 14 }) : name === "recall" ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.IconRightUpOutlineRegular, { size: 14 }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.IconChevronRightOutlineRegular, { size: 14 });
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
    import_dsh_client_ui_primitives8.DisclosureRow,
    {
      className: "taskline-tool-update",
      icon,
      title,
      open: expanded,
      expandable: !pending2,
      onToggle: toggle,
      running: pending2,
      expandOnRowClick: true,
      collapsedContent: described.summary === null || described.summary === void 0 || described.summary === "" ? null : /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "taskline-tool-summary", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "taskline-tool-sep", "aria-hidden": "true", children: "\xB7" }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: described.summary })
      ] }),
      headerAccessory: openTree === void 0 || result === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.Button, { size: "sm", variant: "ghost", className: "taskline-card-open", "aria-label": t("dock.open"), title: t("dock.open"), onClick: () => {
        openTree(focusId);
      }, children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.IconRightUpOutlineRegular, { size: 14 }) }),
      children: result === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("pre", { className: failed ? "taskline-card-failure" : "taskline-card-raw", children: payloadText(block) }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("section", { className: "taskline-task-card", "aria-label": title, children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("header", { className: "taskline-card-heading", children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("strong", { title, children: [
            icon,
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: title }),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.Tag, { tone: "neutral", children: label2(name, t) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_dsh_client_ui_primitives8.Tag, { tone: name === "compress" ? "success" : name === "recall" ? "info" : "neutral", children: name === "compress" ? t("card.units", { count: list.length }) : name === "recall" ? t("card.appended", { count: result?.passages?.length ?? 0 }) : t("card.items", { count: list.length }) })
        ] }),
        list.length > 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(RowList, { rows: list, t }) : null,
        Number.isFinite(result?.tasksOmitted) && result.tasksOmitted > 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("div", { className: "taskline-card-meta", children: /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { children: t("card.tasksOmitted", { count: result.tasksOmitted }) }) }) : null,
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("details", { className: "taskline-card-details", children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("summary", { className: "taskline-muted", children: t("card.raw") }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("pre", { className: "taskline-card-raw", children: payloadText(block) })
        ] })
      ] })
    }
  );
}

// packages/dsh-taskline-ui/src/client/TasklineIcon.jsx
var import_dsh_client_ui_primitives9 = require("@deepseek-ai/dsh-client-ui-primitives");
var import_jsx_runtime9 = require("react/jsx-runtime");
function TasklineIcon({ size = 14 }) {
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_dsh_client_ui_primitives9.IconChecklistOutlineRegular, { size });
}

// packages/dsh-taskline-ui/src/client/index.js
var inject = ["slots", "sidebarRightTabs", "sidebarRight", "connection", "configForms", "locale"];
function apply(ctx) {
  installStyles();
  ctx.effect(() => ctx.locale.register("taskline", dictionaries), "taskline: locale");
  const t = ctx.locale.bind("taskline");
  ctx.effect(() => {
    let lastSynced = null;
    const sync = () => {
      const active = ctx.locale.getSnapshot().active;
      if (active === lastSynced) return;
      lastSynced = active;
      try {
        ctx.connection.rpc.call("/taskline", "locale", { active }, new AbortController().signal).catch(() => {
          lastSynced = null;
        });
      } catch {
        lastSynced = null;
      }
    };
    const stopLocale = ctx.locale.subscribe(sync);
    sync();
    return () => {
      stopLocale();
    };
  }, "taskline: host locale sync");
  ctx.slots.inject("conversation.input.dock", () => ctx.slots.register({
    name: "conversation.input.dock",
    id: "taskline",
    order: 30,
    locale: "taskline",
    inject: (sessionId) => ({ openTree: (taskId) => {
      requestSelection(sessionId, taskId);
      ctx.sidebarRight.openTabIn(sessionId, "taskline");
    } })
  }, Dock));
  for (const tool of TOOL_NAMES) {
    ctx.slots.inject("tool.call.toolview", () => ctx.slots.register({
      name: "tool.call.toolview",
      key: tool,
      locale: "taskline",
      // A card opens the tree focused on the task it touched, when it knows one.
      inject: (sessionId) => ({ openTree: (taskId) => {
        requestSelection(sessionId, taskId);
        ctx.sidebarRight.openTabIn(sessionId, "taskline");
      } })
    }, ToolCard));
  }
  ctx.effect(() => ctx.sidebarRightTabs.register({
    id: "dsh-taskline-ui",
    kind: "taskline",
    priority: "extension",
    title: () => t("tab.title"),
    // The guide entry is what the sidebar's tool list shows; without it taskline has no entry there.
    guide: [
      {
        id: "taskline",
        order: 60,
        title: () => t("tab.title"),
        description: () => t("tab.guide"),
        icon: TasklineIcon
      }
    ]
  }), "taskline: right tab");
  ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register({
    name: "sidebar.right.pane.tab",
    key: "dsh-taskline-ui",
    locale: "taskline",
    inject: (sessionId) => ({
      sessionId,
      request: (method, payload) => ctx.connection.rpc.call("/taskline", method, { sessionId, ...payload }, new AbortController().signal),
      requestTask: (payload) => ctx.connection.rpc.call("/taskline", "request", { sessionId, ...payload }, new AbortController().signal)
    })
  }, Panel));
  ctx.slots.inject("plugins.bundle.config", () => ctx.slots.register({
    name: "plugins.bundle.config",
    key: "dsh-taskline",
    inject: () => ({ settings: ctx.configForms.get("taskline") }),
    locale: "taskline",
    inject: () => ({ settings: ctx.configForms.get("taskline") })
  }, SettingsPanel));
}

		return module.exports;
	}
});
