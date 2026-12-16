window.__ModuleLoader__.load({
	id: "dsh-taskline-ui",
	factory: (require) => {
		var module = { exports: {} };
		var exports = module.exports;
const TIMELINE_CSS="/* Use Harness semantic tokens across themes. */\n.timeline-tool-update{container-type:inline-size;container-name:timeline-card;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size,13px);line-height:1.5}\n.timeline-tool-update *{box-sizing:border-box}\n.timeline-tool-summary{display:flex;align-items:center;gap:8px;min-width:0;margin-inline-start:8px;color:var(--dsw-alias-label-secondary)}\n.timeline-tool-summary>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.timeline-tool-summary>span:last-child{flex:none;font-variant-numeric:tabular-nums;white-space:nowrap}\n.timeline-card-open{display:inline-flex!important;align-items:center;justify-content:center;width:24px!important;height:24px!important;padding:4px!important;border:0!important;background:none!important;color:var(--dsw-alias-label-tertiary)!important}\n.timeline-task-card{margin:6px 0 12px 22px;border:0.5px solid var(--dsw-alias-border-l2);border-radius:var(--dsw-radius-md);background:var(--dsw-specific-sidebar-fill);overflow:hidden;padding-top:12px}\n.timeline-card-heading{display:flex;align-items:center;justify-content:space-between;gap:12px;padding-inline:14px}\n.timeline-card-heading>strong{display:flex;align-items:center;gap:6px;min-width:0;font-size:13px;font-weight:500}\n.timeline-card-heading>strong>svg{flex:none;color:var(--dsw-alias-label-secondary)}\n.timeline-card-heading>strong>span{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.timeline-card-progress{display:flex;align-items:baseline;gap:8px;flex:none;font-variant-numeric:tabular-nums;white-space:nowrap}\n.timeline-card-progress>svg{align-self:center;color:var(--dsw-alias-label-tertiary)}\n.timeline-card-progress>strong{font-size:26px;line-height:30px;font-weight:500;color:var(--dsw-alias-label-secondary)}\n.timeline-card-progress>strong:last-child{color:var(--dsw-alias-label-primary)}\n.timeline-task-card[data-increased=true] .timeline-card-progress>strong:last-child{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 70%,var(--dsw-alias-label-primary))}\n.timeline-card-progress>strong>span{font-size:13px;color:var(--dsw-alias-label-secondary)}\n.timeline-card-meta{display:flex;align-items:center;justify-content:space-between;gap:8px;margin:2px 14px 10px;font-size:11px;line-height:18px;color:var(--dsw-alias-label-secondary)}\n.timeline-card-meta>span:first-child{min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.timeline-card-meta>span:last-child{flex:none;white-space:nowrap;font-variant-numeric:tabular-nums}\n.timeline-card-tasks{list-style:none;margin:0;padding:4px 8px 6px;border-top:0.5px solid var(--dsw-alias-border-l1)}\n.timeline-card-tasks>li+li{border-top:0.5px solid var(--dsw-alias-border-l1)}\n.timeline-card-task{display:flex;align-items:center;gap:8px;width:100%;min-height:32px;padding:5px 6px;border:0;border-radius:6px;background:none;color:var(--dsw-alias-label-primary);font:inherit;text-align:start;cursor:pointer;transition:background-color 120ms ease}\n.timeline-tool-update :is(button,[role=button]):focus-visible{outline:2px solid var(--dsw-alias-link);outline-offset:2px}\n.timeline-card-status{display:flex;align-items:center;justify-content:center;flex:none;width:14px;color:var(--dsw-alias-label-secondary)}\n.timeline-card-task[data-status=done] .timeline-card-status{color:color-mix(in srgb,var(--dsw-alias-state-success-primary) 70%,var(--dsw-alias-label-primary))}\n.timeline-card-task[data-status=active] .timeline-card-status{color:var(--dsw-alias-state-business-primary)}\n.timeline-card-task[data-status=blocked] .timeline-card-status{color:var(--dsw-alias-state-warn-primary)}\n.timeline-card-task-copy{display:flex;align-items:baseline;gap:8px;flex:1;min-width:0;overflow:hidden}\n.timeline-card-task-copy>span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.timeline-card-task-copy>span:first-child{flex:none;max-width:55%;font-size:12px}\n.timeline-card-task-copy>span:last-child{min-width:0;flex:1;font-size:11px;color:var(--dsw-alias-label-secondary)}\n.timeline-card-task-progress{display:flex;align-items:center;gap:5px;flex:none;white-space:nowrap;font-size:11px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}\n.timeline-card-task-progress>span:last-child{color:var(--dsw-alias-label-primary)}\n.timeline-card-state{flex:none;font-size:10px;color:var(--dsw-alias-label-secondary);white-space:nowrap}\n.timeline-card-task[data-status=blocked] .timeline-card-state{padding:0 4px;border-radius:4px;background:var(--dsw-alias-state-warn-tertiary);color:var(--dsw-alias-label-primary)}\n.timeline-card-more{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;min-height:32px;border:0;border-top:0.5px solid var(--dsw-alias-border-l1);background:none;color:var(--dsw-alias-label-secondary);font:inherit;font-size:11px;cursor:pointer}\n.timeline-card-raw,.timeline-card-failure{margin:6px 0 12px 22px;max-height:240px;overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;font-size:12px}\n.timeline-card-failure{color:var(--dsw-alias-state-error-primary)}\n.timeline-card-inspect{margin-inline-start:22px}\n@container timeline-card (max-width:600px){.timeline-task-card{margin-inline-start:0}.timeline-card-heading{gap:8px;padding-inline:12px}.timeline-card-heading>strong{font-size:12px}.timeline-card-progress{gap:5px}.timeline-card-progress>strong{font-size:23px}.timeline-card-meta{margin-inline:12px;font-size:10px}.timeline-card-task{gap:6px}.timeline-card-task-copy{gap:6px}.timeline-card-task-copy>span:first-child{font-size:11px}.timeline-card-task-copy>span:last-child,.timeline-card-task-progress{font-size:10px}}\n@container timeline-card (max-width:360px){.timeline-card-heading{flex-wrap:wrap}.timeline-card-heading>strong{width:100%}.timeline-card-progress{margin-inline-start:auto}.timeline-card-meta{flex-wrap:wrap}.timeline-card-meta>span:last-child{margin-inline-start:auto}.timeline-card-task-progress>span:first-child:not(:last-child),.timeline-card-task-progress>svg{display:none}}\n.dsh-timeline{--timeline-level:var(--dsw-alias-chart-messages);--timeline-border:color-mix(in srgb,var(--dsw-alias-label-secondary) 35%,var(--dsw-alias-border-l1));--timeline-line:color-mix(in srgb,var(--dsw-alias-label-secondary) 50%,var(--dsw-alias-border-l1));--timeline-status:var(--dsw-alias-label-secondary);box-sizing:border-box;height:100%;overflow:auto;padding:16px;color:var(--dsw-alias-label-primary);font-size:var(--dsh-content-font-size,13px);line-height:1.5;overflow-wrap:anywhere}\n.dsh-timeline *{box-sizing:border-box}\n.dsh-timeline [data-level=\"0\"]{--timeline-level:var(--dsw-alias-chart-messages)}\n.dsh-timeline [data-level=\"1\"]{--timeline-level:var(--dsw-alias-state-success-primary)}\n.dsh-timeline [data-level=\"2\"]{--timeline-level:var(--dsw-alias-state-done-primary)}\n.dsh-timeline [data-level=\"3\"]{--timeline-level:var(--dsw-alias-state-warn-primary)}\n.dsh-timeline [data-level=\"4\"]{--timeline-level:var(--dsw-alias-state-error-primary)}\n:is(.dsh-timeline,.timeline-dock) [data-status=done]{--timeline-status:var(--dsw-alias-state-success-primary)}\n:is(.dsh-timeline,.timeline-dock) [data-status=active]{--timeline-status:var(--dsw-alias-state-business-primary,var(--dsw-alias-link))}\n:is(.dsh-timeline,.timeline-dock) [data-status=blocked]{--timeline-status:var(--dsw-alias-state-warn-primary)}\n:is(.dsh-timeline,.timeline-dock) [data-status=paused],:is(.dsh-timeline,.timeline-dock) [data-status=pending]{--timeline-status:var(--dsw-alias-label-secondary)}\n.dsh-timeline h1,.dsh-timeline h2,.dsh-timeline h3,.dsh-timeline h4{font:inherit;font-weight:500;margin:0}\n.dsh-timeline h4{margin-block:12px 4px}\n.dsh-timeline p{margin:8px 0}\n.dsh-timeline button,.dsh-timeline select,.dsh-timeline input,.dsh-timeline textarea{font:inherit;color:inherit}\n.dsh-timeline button{cursor:pointer}\n.dsh-timeline :is(button,select,input,textarea),.timeline-dock-action{transition:background-color 120ms ease,border-color 120ms ease,color 120ms ease}\n.timeline-dock-action svg{transition:transform 180ms ease}\n.timeline-task-tree,.timeline-detail-page,.timeline-viewport,.timeline-return-now{animation:timeline-enter 150ms ease-out}\n@keyframes timeline-enter{from{opacity:.65}to{opacity:1}}\n.dsh-timeline button:disabled{cursor:default;opacity:.5}\n.dsh-timeline :is(button,select,input,textarea,a,summary):focus-visible,.timeline-scroll:focus-visible{outline:2px solid var(--dsw-alias-link);outline-offset:3px}\n.dsh-timeline select{background:var(--dsw-alias-bg-base);border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);padding:5px 8px}\n.timeline-muted{font-size:.85em;color:var(--dsw-alias-label-secondary)}\n.timeline-error,.timeline-notice{font-size:.9em;padding:10px 12px;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:var(--dsw-radius-md);background:color-mix(in srgb,currentColor 5%,transparent)}\n.timeline-error{color:var(--dsw-alias-state-error-primary)}\n.timeline-notice{color:var(--dsw-alias-label-secondary)}\n.timeline-transfer{font-size:var(--dsh-content-font-size,13px);overflow-wrap:anywhere}\n.timeline-transfer-options{display:grid;gap:12px}\n.timeline-transfer-options label{display:flex;align-items:center;gap:8px}\n.timeline-delete{color:var(--dsw-alias-state-error-primary)!important}\n.timeline-panel-header,.timeline-heading{display:flex;align-items:center;justify-content:space-between;gap:12px}\n.timeline-panel-header{padding-bottom:16px}\n.timeline-panel-header strong,.timeline-panel-header small{display:block}\n.timeline-panel-header small{margin-top:2px;font-size:.85em;color:var(--dsw-alias-label-secondary)}\n.timeline-tabs{display:flex;border-bottom:0.5px solid var(--dsw-alias-border-l1);gap:20px;margin-bottom:20px}\n.timeline-tabs>button{display:flex;align-items:center;gap:6px;position:relative;border:0;background:none;color:var(--dsw-alias-label-secondary);padding:10px 0 12px;font-weight:500}\n.timeline-tabs>button[aria-selected=true]{color:var(--dsw-alias-link)}\n.timeline-tabs>button[aria-selected=true]:after{content:'';position:absolute;height:2px;inset-inline:0;bottom:-1px;background:currentColor;border-radius:2px}\n.timeline-tab-count{font-size:.75em;line-height:1;padding:3px 5px;background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-secondary);border-radius:5px;font-variant-numeric:tabular-nums}\n.timeline-heading{margin:20px 0 12px}\n.timeline-task-tree>.timeline-heading{margin-top:0}\n.timeline-overview{border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);padding:14px 16px;background:color-mix(in srgb,var(--timeline-status) 3%,var(--dsw-alias-bg-base))}\n.timeline-overview-title{display:flex;justify-content:space-between;align-items:start;gap:12px;margin-bottom:16px}\n.timeline-overview-title>strong{font-size:.95em;font-weight:500;line-height:1.4}\n.timeline-overall{display:flex;align-items:center;gap:14px}\n.timeline-overall strong{font-size:28px;font-weight:500;font-variant-numeric:tabular-nums;line-height:1.2;letter-spacing:-.03em}\n.timeline-overall strong>span{font-size:16px;margin-inline-start:1px;color:var(--dsw-alias-label-secondary)}\n.timeline-progress{height:6px;min-width:0;flex:1;background:var(--dsw-alias-bg-layer-1);border:0.5px solid var(--dsw-alias-border-l1);border-radius:8px;overflow:hidden}\n.timeline-progress>span{position:relative;display:block;height:100%;background:var(--timeline-status);border-radius:inherit;transition:width 320ms cubic-bezier(.2,.8,.2,1),background-color 180ms ease}\n.timeline-progress[data-segmented]{position:relative;display:flex;isolation:isolate}\n.timeline-progress[data-segmented]>[data-part]{flex:none;min-width:0;border-radius:0;overflow:hidden;transition:width 320ms cubic-bezier(.2,.8,.2,1),filter 120ms ease,box-shadow 120ms ease}\n.timeline-progress[data-segmented]>[data-part=done]{background:var(--dsw-alias-state-success-primary)}\n.timeline-progress[data-segmented]>[data-part=active]{background:var(--dsw-alias-state-business-primary,var(--dsw-alias-link))}\n.timeline-progress[data-segmented]>[data-part=pending]{background:var(--dsw-alias-bg-base)}\n.timeline-progress[data-segmented]>[data-part=blocked]{background:repeating-linear-gradient(135deg,color-mix(in srgb,var(--dsw-alias-label-secondary) 22%,var(--dsw-alias-bg-base)) 0 3px,var(--dsw-alias-bg-base) 3px 6px)}\n.timeline-progress[data-segmented]>[data-part=done]{border-start-start-radius:inherit;border-end-start-radius:inherit}\n.timeline-progress[data-segmented]>:is([data-part=blocked],[data-part=active],[data-tip=true]){border-start-end-radius:inherit;border-end-end-radius:inherit}\n.timeline-progress[data-segmented]>.timeline-progress-highlight{position:absolute;inset-block:0;inset-inline-start:0;background:transparent;border-radius:inherit;overflow:hidden;pointer-events:none}\n.timeline-progress[data-segmented]:focus-visible{outline:2px solid var(--dsw-alias-link);outline-offset:3px}\n.timeline-overall .timeline-progress{height:8px}\n:is(.timeline-overview,.timeline-dock) :is(.timeline-progress:not([data-segmented])[data-status=active]>span,.timeline-progress>[data-flow=true]):after{content:'';position:absolute;inset:0;background:linear-gradient(100deg,transparent 15%,color-mix(in srgb,var(--dsw-alias-bg-base) 35%,transparent) 50%,transparent 85%);transform:translateX(-100%);animation:timeline-flow 3s linear infinite}\n@keyframes timeline-flow{to{transform:translateX(100%)}}\n.timeline-task-stats{display:flex;align-items:center;justify-content:space-between;flex-wrap:wrap;gap:4px 12px;margin-top:12px;font-size:.78em;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}\n.timeline-eta{display:inline-flex;align-items:center;gap:4px;white-space:nowrap}\n.timeline-task-controls{display:grid;gap:8px;font-size:.9em}\n.timeline-task-controls>.timeline-task-grid{display:grid;grid-template-columns:minmax(0,1.4fr) repeat(2,minmax(0,1fr));gap:8px}\n.timeline-playback-anchor{display:flex;align-items:stretch;min-width:0}\n.timeline-playback-anchor:focus-visible{outline:2px solid var(--dsw-alias-link);outline-offset:3px;border-radius:var(--dsw-radius-md)}\n.timeline-priority-menu{display:block!important;min-width:0}\n.dsh-timeline .timeline-priority-menu .timeline-task-action{height:100%}\n.dsh-timeline .timeline-task-action{display:flex;align-items:center;justify-content:center;gap:6px;width:100%;height:auto;min-height:40px;padding:8px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base);font-size:inherit;line-height:1.35;text-align:center}\n.timeline-playback-pending{font-weight:500;letter-spacing:.08em;line-height:1;color:var(--dsw-alias-label-secondary)}\n.timeline-playback-retry{position:absolute;top:3px;inset-inline-end:3px;width:5px;height:5px;border-radius:50%;corner-shape:round;background:var(--dsw-alias-state-warn-primary)}\n.timeline-task-action>svg{flex:none}\n.timeline-task-action>span{min-width:0;max-width:100%}\n.dsh-timeline .timeline-task-action[aria-pressed=true]{color:var(--dsw-alias-link);border-color:currentColor;background:color-mix(in srgb,currentColor 8%,var(--dsw-alias-bg-base))}\n.dsh-timeline .timeline-priority-trigger{gap:4px;padding-inline:6px}\n.timeline-priority-title{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.timeline-priority-trigger>svg{color:var(--dsw-alias-label-secondary)}\n.timeline-priority-trigger>.timeline-priority-badge{font-size:inherit}\n.timeline-task-action[data-action=pause] svg{color:var(--dsw-alias-state-warn-primary)}\n.timeline-task-action:is([data-action=resume],[data-action=done]) svg{color:var(--dsw-alias-state-success-primary)}\n.timeline-priority-badge[data-priority=P0]{--timeline-priority:var(--dsw-alias-state-error-primary)}\n.timeline-priority-badge[data-priority=P1]{--timeline-priority:var(--dsw-alias-state-warn-primary)}\n.timeline-priority-badge[data-priority=P2]{--timeline-priority:var(--dsw-alias-state-business-primary)}\n.timeline-priority-badge[data-priority=P3]{--timeline-priority:var(--dsw-alias-label-secondary)}\n.timeline-priority-badge{display:inline-block;flex:none;padding:1px 5px;line-height:1.3;border-radius:4px;font-size:11px;font-weight:500;color:var(--timeline-priority,var(--dsw-alias-label-secondary));background:color-mix(in srgb,currentColor 8%,transparent)}\n.timeline-priority-option{display:flex;align-items:center;gap:8px}\n.timeline-task-controls>small{font-size:inherit;line-height:1.5;overflow-wrap:anywhere}\n.timeline-plan-controls>small{display:block;margin-top:8px;font-size:.82em;line-height:1.5;overflow-wrap:anywhere}\n.dsh-timeline .timeline-playback{position:relative;display:inline-flex;align-items:center;justify-content:center;flex:none;width:30px;height:30px;padding:0;white-space:nowrap;font-size:13px;line-height:1;border:1px solid color-mix(in srgb,currentColor 25%,transparent);border-radius:var(--dsw-radius-md);color:var(--dsw-alias-state-success-primary);background:color-mix(in srgb,currentColor 8%,transparent)}\n.dsh-timeline .timeline-playback[data-action=pause]{color:var(--dsw-alias-state-warn-primary)}\n.timeline-tree-navigation{display:grid;grid-template-columns:30px minmax(0,1fr) 30px;align-items:center;gap:8px;position:relative;padding-inline:34px;margin:0 0 16px;min-height:44px}\n.timeline-tree-navigation[data-single]{grid-template-columns:minmax(0,1fr)}\n.timeline-tree-label{min-width:0;text-align:center}\n.timeline-tree-label>small{display:block;font-size:.75em;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}\n.timeline-tree-picker{display:flex;align-items:center;justify-content:center;min-width:0}\n.timeline-tree-picker select{appearance:none;max-width:100%;min-width:0;text-overflow:ellipsis;text-align:center;text-align-last:center;font-weight:500;border:0;background:none;padding:4px 8px;cursor:pointer}\n.timeline-tree-picker select:focus-visible{background:var(--dsw-alias-interactive-bg-hover)}\n.timeline-tree-actions{position:absolute;inset-inline-end:0;top:7px}\n.dsh-timeline .timeline-icon-button{display:inline-flex;align-items:center;justify-content:center;flex:none;width:30px;height:30px;padding:5px;border:0;background:transparent;border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-secondary)}\n.dsh-timeline .timeline-estimate-help{width:24px;height:24px;padding:4px}\n.timeline-tasks,.timeline-tasks ul{list-style:none;padding:0;margin:0}\n.timeline-tasks{padding-bottom:4px}\n.timeline-tasks ul{margin-inline-start:11px;padding-inline-start:12px;border-inline-start:1.5px solid var(--timeline-line)}\n.timeline-tasks ul>li{position:relative}\n.timeline-tasks ul>li:before{content:'';position:absolute;inset-inline-start:-12px;top:26px;width:12px;border-block-start:1.5px solid var(--timeline-line);pointer-events:none}\n.timeline-task{display:flex;align-items:center;gap:6px;min-height:52px;border-radius:var(--dsw-radius-md);padding:4px}\n.timeline-task[data-selected=true]{background:var(--dsw-alias-bg-layer-1)}\n.timeline-disclosure,.timeline-leaf{width:20px;height:28px;flex:none;display:flex;align-items:center;justify-content:center;border:0;background:none;padding:0;color:var(--dsw-alias-label-secondary)}\n.timeline-caret{display:flex;transition:transform .16s ease}\n.timeline-caret[data-expanded=true]{transform:rotate(90deg)}\n.timeline-status-dot{width:6px;height:6px;border:1px solid currentColor;border-radius:50%;corner-shape:round}\n.timeline-leaf{color:var(--timeline-status)}\n.timeline-leaf[data-status=active] .timeline-status-dot{background:currentColor}\n.timeline-task-title{min-width:0;flex:1;text-align:start;border:0;background:none;padding:4px 0}\n.timeline-task-title>span{display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.timeline-task-title>small{display:flex;align-items:center;gap:6px;color:var(--dsw-alias-label-secondary);font-size:.78em;margin-top:4px}\n.timeline-task-title small>[data-tone]{flex:none;font-size:11px;padding:0 6px;line-height:16px}\n.timeline-task-note{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.timeline-task .timeline-progress{flex:none;width:40px;height:4px}\n.timeline-percent{font-size:.78em;font-variant-numeric:tabular-nums;min-width:8ch;flex:none;text-align:end;color:var(--dsw-alias-label-secondary)}\n.timeline-dock{box-sizing:border-box;width:calc(100% - 2 * var(--dsh-composer-side-clearance) - 4 * var(--dsh-composer-dock-inset));margin:0 auto;color:var(--dsw-alias-label-primary);font-size:13px;line-height:20px}\n.timeline-dock *{box-sizing:border-box}\n.timeline-dock-bar{display:flex;align-items:center;gap:10px;max-width:calc(var(--dsh-composer-card-max-width) - 4 * var(--dsh-composer-dock-inset));height:36px;margin:0 auto;padding:4px 5px 4px 12px}\n.timeline-annotation-editor{--dsh-scrollbar-thumb:var(--dsw-alias-scrollbar-bg-l2);--dsh-scrollbar-thumb-hover:var(--dsw-alias-scrollbar-hover-l2)}\n.timeline-dock-bar,.timeline-annotation-editor{position:relative;isolation:isolate;--dsw-elevation-stroke-color:var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);box-shadow:var(--dsw-elevation-panel)}\n.timeline-dock-bar:before,.timeline-annotation-editor:before{content:'';position:absolute;z-index:-1;inset:0;border-radius:inherit;background:var(--dsw-specific-menu);backdrop-filter:var(--dsw-menu-backdrop-filter);pointer-events:none}\n.timeline-dock-bar{cursor:pointer;user-select:none}\n.timeline-dock-highlight{position:absolute;z-index:-1;inset:0;border-radius:inherit;background:var(--dsw-alias-interactive-bg-hover);opacity:0;transition:opacity 120ms ease;pointer-events:none}\n.timeline-dock-bar:active>.timeline-dock-highlight{opacity:1;background:var(--dsw-alias-interactive-bg-active)}\n.timeline-dock .timeline-dock-toggle:active:not(:disabled){background:transparent}\n.timeline-dock-bar>.timeline-dock-remove:active~.timeline-dock-highlight{opacity:0}\n.timeline-dock-title{flex:0 1 auto;min-width:0;max-width:min(30%,18ch);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;font-weight:500}\n.timeline-dock .timeline-progress{flex:1;min-width:24px;height:8px}\n.timeline-dock-percent{flex:none;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}\n.timeline-dock-action{flex:none;width:28px;height:28px;padding:0;border-radius:999px;corner-shape:round;color:var(--dsw-alias-label-secondary)}\n.timeline-dock-label{position:absolute;width:1px;height:1px;margin:-1px;overflow:hidden;clip-path:inset(50%);white-space:nowrap}\n.timeline-dock-close{display:none}\nbody:has(.dsh-timeline[data-timeline-dock-open=true]) .timeline-dock[data-current-tree=true] .timeline-dock-open{display:none}\nbody:has(.dsh-timeline[data-timeline-dock-open=true]) .timeline-dock[data-current-tree=true] .timeline-dock-close{display:block}\nbody:has(.dsh-timeline[data-timeline-dock-open=true]) .timeline-dock[data-current-tree=true] .timeline-dock-action svg{transform:rotate(180deg)}\n.timeline-dock button:focus-visible{outline:2px solid var(--dsw-alias-link);outline-offset:2px}\n .timeline-scroll-hint{margin:0 0 14px!important;line-height:1.5}\n.timeline-column-headers,.timeline-columns{display:grid;transition:grid-template-columns 210ms cubic-bezier(.2,.8,.2,1)}\n.timeline-column-headers{overflow:hidden;scrollbar-gutter:stable;border:1.25px solid var(--timeline-border);border-bottom:0;border-radius:var(--dsw-radius-md) var(--dsw-radius-md) 0 0;background:var(--dsw-alias-bg-base)}\n.timeline-column-headers button{display:flex;align-items:center;justify-content:center;gap:5px;min-width:0;min-height:38px;padding:6px 2px;border:0;border-inline-start:0.5px solid var(--dsw-alias-border-l1);background:none;color:var(--dsw-alias-label-secondary);font-size:11px;white-space:nowrap}\n.timeline-column-headers button strong{font-weight:500;overflow:hidden;text-overflow:clip}\n.timeline-column-headers button[aria-pressed=true]{color:var(--dsw-alias-label-primary);box-shadow:inset 0 -2px var(--timeline-level);background:color-mix(in srgb,var(--timeline-level) 5%,var(--dsw-alias-bg-base))}\n.timeline-column-headers button[data-history=true] .timeline-level-dot{background:transparent;box-shadow:inset 0 0 0 1px var(--timeline-level)}\n.timeline-ruler-heading{align-self:center;font-size:10px;text-align:center;color:var(--dsw-alias-label-secondary)}\n.timeline-level-dot{display:inline-block;width:6px;height:6px;flex:none;border-radius:50%;corner-shape:round;background:var(--timeline-level)}\n.timeline-viewport{position:relative}\n.timeline-table-scroll{overflow-x:auto}\n.timeline-font-metric{position:absolute;width:1em;height:1em;visibility:hidden;pointer-events:none}\n.timeline-scroll{height:clamp(280px,55vh,560px);overflow-y:auto;overflow-x:hidden;scrollbar-gutter:stable;overscroll-behavior:contain;overflow-anchor:none;border:1.25px solid var(--timeline-border);border-radius:0 0 var(--dsw-radius-md) var(--dsw-radius-md)}\n.timeline-canvas{position:relative;min-width:0}\n.timeline-now{position:absolute;inset-inline-start:0;top:0;z-index:3;width:51px;border-top:1px solid var(--dsw-alias-link);padding:3px 2px;background:var(--dsw-alias-bg-base);font-size:9px;line-height:12px;color:var(--dsw-alias-link);pointer-events:none}\n.timeline-tick{position:absolute;inset-inline:0;border-top:0.5px solid var(--dsw-alias-border-l1);pointer-events:none}\n.timeline-tick time{position:absolute;inset-inline-start:3px;top:-7px;width:45px;line-height:12px;font-size:9px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-base)}\n.timeline-tick-major{border-top-color:color-mix(in srgb,var(--dsw-alias-label-secondary) 35%,var(--dsw-alias-border-l1))}\n.timeline-tick-major time{font-weight:500;color:var(--dsw-alias-label-primary)}\n.timeline-tick-minor{border-top-color:color-mix(in srgb,var(--dsw-alias-border-l1) 55%,transparent)}\n.timeline-tick-minor time{color:var(--dsw-alias-label-tertiary,var(--dsw-alias-label-secondary))}\n.timeline-columns{position:absolute;inset:0;z-index:2;pointer-events:none}\n.timeline-column{position:relative;min-width:0;border-inline-start:0.5px solid var(--dsw-alias-border-l1);container-type:inline-size}\n.timeline-column[data-focused=true]{background:color-mix(in srgb,var(--timeline-level) 2%,transparent)}\n.timeline-block{position:absolute;display:block;inset-inline:3px;min-width:0;overflow:hidden;border:0.5px solid color-mix(in srgb,var(--timeline-level) 35%,var(--dsw-alias-border-l1));border-inline-start:3px solid var(--timeline-level);border-radius:5px;text-align:start;color:var(--dsw-alias-label-primary);background:color-mix(in srgb,var(--timeline-level) 8%,var(--dsw-alias-bg-base));padding:0;pointer-events:auto}\n.timeline-block[data-needs-focus=true]{cursor:zoom-in}\n.timeline-block[data-density=bar]{border-block:0;border-radius:1px}\n.timeline-block:focus-visible{z-index:4}\n.timeline-block:not([data-density=bar]):focus-visible{outline-offset:-2px!important}\n.timeline-block-content{position:absolute;inset-inline:0;display:flex;flex-direction:column;align-items:stretch;gap:4px;padding:6px 8px;line-height:1.5;overflow:hidden;max-height:100%}\n.timeline-block-open,.timeline-block-mark{display:none}\n.timeline-block[data-density=compact] .timeline-block-content{padding:2px 6px}\n.timeline-block[data-density=compact] .timeline-block-copy{display:block;white-space:nowrap;text-overflow:ellipsis}\n.timeline-block[data-density=bar] .timeline-block-content{height:100%;padding:0;justify-content:center}\n.timeline-block[data-density=bar] .timeline-block-mark{display:block;text-align:center;line-height:0;font-size:14px}\n@container(max-width:96px){.timeline-block .timeline-block-time{display:none}.timeline-block[data-density=full] .timeline-block-content{padding:4px 5px}}\n@container(max-width:56px){.timeline-block:not([data-density=bar]) .timeline-block-copy,.timeline-block .timeline-block-time{display:none}.timeline-block:not([data-density=bar]) .timeline-block-content{padding:2px}.timeline-block:not([data-density=bar]) .timeline-block-open{display:block;text-align:center;white-space:nowrap;font-size:0;line-height:1.5}.timeline-block-open:after{content:'↗';font-size:14px}}\n.timeline-block-time{display:block;flex:none;font-size:.8em;line-height:1.4;white-space:nowrap;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}\n.timeline-block-copy{display:-webkit-box;-webkit-box-orient:vertical;overflow:hidden;line-height:1.5}\n.timeline-block[data-source=no-activity]{border-inline-start-color:var(--dsw-alias-border-l1);color:var(--dsw-alias-label-secondary);background:var(--dsw-alias-bg-layer-1)}\n.dsh-timeline .timeline-return-now{position:absolute;z-index:6;inset-inline-end:18px;bottom:12px;display:flex;align-items:center;gap:6px;border:0.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);border-radius:24px;box-shadow:0 3px 16px color-mix(in srgb,var(--dsw-alias-label-primary) 12%,transparent);padding:7px 12px;font-size:11px}\n.timeline-detail-header{display:flex;align-items:center;gap:8px;margin:0 0 12px}\n.timeline-detail-header>h2{flex:1;min-width:0;font-size:1.05em}\n.timeline-detail-header>.timeline-icon-button{margin-inline-start:-6px}\n.timeline-detail-page>.timeline-details{margin:0;padding:0;border:0}\n.dsh-timeline[data-detail]{display:flex;flex-direction:column;overflow:hidden}\n.dsh-timeline[data-detail]>.timeline-panel-header,.dsh-timeline[data-detail]>.timeline-tabs{flex:none}\n.dsh-timeline[data-detail]>[role=tabpanel]{display:flex;flex-direction:column;flex:1;min-height:0}\n.timeline-detail-page,.timeline-detail-layout{display:flex;flex-direction:column;flex:1;min-height:0}\n.timeline-detail-layout>.timeline-detail-header{flex:none}\n.timeline-detail-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain;padding:0 2px 12px;scroll-padding-block:12px}\n.timeline-detail-actions{flex:none;padding-top:12px;border-top:0.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base)}\n.timeline-annotations{margin-top:20px;padding-top:16px;border-top:0.5px solid var(--dsw-alias-border-l1)}\n:is(.timeline-discussion-history,.timeline-task-history){margin-top:20px;border-top:1px solid var(--timeline-border);padding-top:10px}\n.timeline-discussion-history{margin-top:28px;border-top-width:2px}\n:is(.timeline-discussion-history,.timeline-task-history,.timeline-report-children)>summary{width:fit-content;min-height:30px;padding:4px 6px;cursor:pointer;color:var(--dsw-alias-label-secondary);border-radius:var(--dsw-radius-md);transition:background-color 140ms ease,color 140ms ease}\n.timeline-task-history>.timeline-annotation-list{margin-top:12px!important}\n.timeline-discussion-history .timeline-annotations{margin-top:12px;padding-top:0;border:0}\n.timeline-discussion-history .timeline-annotations>h3{display:none}\n.timeline-annotation-target{font-size:.85em;font-weight:500;line-height:1.5;margin:0 0 8px!important}\n.timeline-annotations>h3{margin-bottom:12px;font-weight:500}\n.timeline-annotation-list{list-style:none!important;padding:0!important;margin:0!important;display:grid;gap:12px}\n.timeline-annotation{padding:12px;border:1px solid var(--timeline-border);border-radius:var(--dsw-radius-md)}\n.timeline-annotation-heading{display:flex;align-items:center;flex-wrap:wrap;gap:6px 10px;font-size:.85em}\n.timeline-annotation-heading strong{font-weight:500}\n.timeline-annotation-heading time{flex:1;color:var(--dsw-alias-label-secondary);font-size:.9em}\n.timeline-annotation-heading [data-tone]{font-size:11px;white-space:nowrap}\n.timeline-annotation-reply{margin-top:12px;padding:10px 12px;border-inline-start:2px solid var(--dsw-alias-state-success-primary);background:color-mix(in srgb,var(--dsw-alias-state-success-primary) 4%,transparent);border-radius:var(--dsw-radius-md)}\n.timeline-annotation-editor{display:grid;gap:8px;margin-bottom:10px;padding:12px;animation:timeline-enter 160ms ease-out}\n.timeline-annotation-editor>label{font-size:.85em;color:var(--dsw-alias-label-secondary)}\n.timeline-annotation-editor textarea{width:100%;min-height:64px;max-height:min(24vh,180px);resize:vertical;border:0;border-radius:var(--dsw-radius-md);background:transparent;padding:6px 0;line-height:1.5}\n.dsh-timeline .timeline-annotation-editor textarea:focus-visible{outline:none}\n.timeline-annotation-editor:focus-within{outline:2px solid var(--dsw-alias-link);outline-offset:1px}\n.timeline-annotation-editor>div{display:flex;justify-content:flex-end;gap:8px}\n.timeline-annotation-count{margin-inline-end:auto;align-self:center;font-size:.8em;color:var(--dsw-alias-label-secondary);font-variant-numeric:tabular-nums}\n.timeline-report-note{font-size:.9em!important}\n.timeline-report-children{min-width:0;margin-top:16px;padding-top:10px;border-top:0.5px solid var(--dsw-alias-border-l1)}\n.timeline-report-list{display:grid;gap:8px;margin-top:8px}\n.timeline-report-link{display:flex;align-items:center;gap:8px;width:100%;min-width:0;text-align:start;background:color-mix(in srgb,var(--timeline-level) 6%,var(--dsw-alias-bg-base));border:0.5px solid color-mix(in srgb,var(--timeline-level) 30%,var(--dsw-alias-border-l1));border-inline-start:3px solid var(--timeline-level);border-radius:var(--dsw-radius-md);padding:8px 10px;min-height:38px}\n.timeline-report-link time{flex:none;font-size:.8em;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-secondary)}\n.timeline-report-link>svg{flex:none;color:var(--dsw-alias-label-secondary)}\n.timeline-report-link-copy{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}\n.timeline-details{margin-top:12px;padding-top:8px;border-top:0.5px solid var(--dsw-alias-border-l1)}\n.timeline-details .timeline-heading{margin:4px 0 8px}\n.timeline-empty{padding:24px 16px;text-align:center;border:1.5px dashed var(--timeline-border);border-radius:var(--dsw-radius-md);color:var(--dsw-alias-label-secondary)}\n.timeline-summary{padding:16px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md)}\n.timeline-summary:has(.timeline-detail-header){border-top:3px solid var(--timeline-level)}\n.timeline-summary [data-section=uncertainties] h4{border-inline-start:3px solid var(--dsw-alias-state-warn-primary);padding-inline-start:8px}\n.timeline-summary [data-section=userActions] h4{border-inline-start:3px solid var(--dsw-alias-state-business-primary);padding-inline-start:8px}\n.timeline-details ul{padding-inline-start:20px;margin:4px 0}\n.timeline-details li{margin:6px 0}\n.timeline-report-meta{display:flex;flex-wrap:wrap;gap:6px 16px;color:var(--dsw-alias-label-secondary);font-size:.8em}\n.timeline-markdown{min-width:0;margin-block:8px}\n.timeline-settings{container-type:inline-size;height:auto;overflow:visible;padding:0 0 24px}\n.timeline-page-header{margin-block:0 16px}\n.timeline-page-title{display:flex;align-items:center;gap:12px;flex-wrap:wrap;min-width:0}\n.timeline-settings h2{font-size:16px;font-weight:500;margin:0}\n.timeline-settings h3{font-size:14px;font-weight:500;margin:0 0 12px}\n.timeline-settings-section{padding-block:20px;border-top:0.5px solid var(--dsw-alias-border-l1)}\n.timeline-settings-section>h2{margin-block-end:16px}\n.timeline-save-actions{display:flex;align-items:center;justify-content:flex-end;gap:10px;flex-wrap:wrap;margin-inline-start:auto}\n.timeline-save-actions>span{max-width:260px}\n.dsh-timeline .timeline-primary{background:var(--dsw-alias-label-primary);color:var(--dsw-alias-bg-base);padding:8px 14px;border-radius:var(--dsw-radius-md);white-space:nowrap}\n.timeline-config-controls{display:flex;align-items:start;gap:24px 40px;flex-wrap:wrap}\n.timeline-setting,.timeline-switch-control{display:grid;gap:6px;font-size:.9em;min-width:0}\n.timeline-setting-label{display:flex;align-items:center;gap:6px}\n.timeline-option-help{display:inline-grid;place-items:center;flex:none;width:24px;height:24px;padding:0;border:0;border-radius:var(--dsw-radius-sm);background:none;color:var(--dsw-alias-label-secondary)}\n.timeline-option-help:focus-visible{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}\n.timeline-switch-row{display:flex;align-items:center;min-height:max(34px,calc(1.5em + 14px))}\n.timeline-switch-control+.timeline-config-layout{margin-block-start:20px}\n.timeline-reminder-input{display:flex;align-items:center;gap:8px;white-space:nowrap}\n.timeline-task-metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,9em),1fr));gap:8px;width:100%;margin:16px 0}\n.timeline-task-metrics div{display:grid;align-content:start;gap:6px;padding:12px;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-layer-1)}\n.timeline-task-metrics dt{display:flex;align-items:center;gap:2px;color:var(--dsw-alias-label-secondary);font-size:.8em}\n.timeline-task-metrics dt>.timeline-estimate-help{margin-block:-4px}\n.timeline-task-metrics dd{margin:0;font-size:1.1em;font-weight:500;line-height:1.35;font-variant-numeric:tabular-nums}\n.dsh-timeline input[type=number]{width:88px;border:0.5px solid var(--dsw-alias-border-l1);background:var(--dsw-alias-bg-base);border-radius:var(--dsw-radius-md);padding:7px 8px;font-variant-numeric:tabular-nums;color:var(--dsw-alias-label-primary)}\n.timeline-settings :is(input[type=number],select){height:max(34px,calc(1.5em + 14px));line-height:1.5;padding-block:6px}\n.timeline-config-layout{display:grid;grid-template-columns:minmax(300px,360px) minmax(0,1fr);gap:28px}\n.timeline-levels>p{margin-bottom:20px}\n.timeline-level-list{display:grid;gap:4px;container-type:inline-size}\n.timeline-level-row{display:grid;grid-template-columns:minmax(72px,1fr) auto 30px;align-items:center;gap:8px;position:relative;min-height:72px;border:1.25px solid var(--timeline-border);border-radius:var(--dsw-radius-md);padding:12px}\n.timeline-level-row:has(.timeline-level-choice[aria-pressed=true]){background:var(--dsw-alias-bg-layer-1);border-color:var(--timeline-level)}\n.timeline-level-choice{display:flex;align-items:center;gap:8px;width:100%;min-width:0;border:1px solid transparent;background:none;text-align:start;border-radius:var(--dsw-radius-md);padding:0}\n.timeline-global-choice{display:block;width:100%;min-height:72px;padding:12px 16px;margin:0 0 14px;border:1.25px solid var(--timeline-border);border-radius:var(--dsw-radius-md);background:none;text-align:start}\n.timeline-global-choice[aria-pressed=true]{background:var(--dsw-alias-bg-layer-1);border-color:var(--dsw-alias-link)}\n.timeline-global-choice strong,.timeline-global-choice small{display:block}\n.timeline-global-choice small{font-size:.78em;color:var(--dsw-alias-label-secondary);margin-top:3px}\n.timeline-period-input{display:flex;align-items:center;gap:4px;white-space:nowrap}\n.timeline-period-input input[type=number]{width:4.3em;min-width:0;padding:6px 4px}\n.timeline-period-input select{width:5.1em;padding:6px 4px;white-space:nowrap;flex:none}\n.dsh-timeline .timeline-delete{color:var(--dsw-alias-state-error-primary)}\n.timeline-add-level{display:flex;align-items:center;justify-content:center;width:100%;min-height:52px;border:1.5px dashed var(--timeline-border);border-radius:var(--dsw-radius-md);background:none;color:var(--dsw-alias-label-secondary)}\n.timeline-level-marker{display:flex;align-items:center;justify-content:center;width:28px;height:28px;flex:none;border:0.5px solid color-mix(in srgb,var(--timeline-level) 55%,var(--dsw-alias-border-l1));background:color-mix(in srgb,var(--timeline-level) 10%,transparent);border-radius:50%;corner-shape:round;font-size:.8em;color:var(--dsw-alias-label-primary)}\n.timeline-level-choice strong,.timeline-level-choice small{display:block}\n.timeline-level-choice small{font-size:.78em;color:var(--dsw-alias-label-secondary);margin-top:2px}\n.timeline-prompt-editor{min-width:0}\n.timeline-prompt-editor .timeline-heading{margin-top:0;align-items:start}\n.timeline-prompt-editor textarea,.timeline-task-prompt textarea{display:block;width:100%;resize:vertical;line-height:1.65;border:0.5px solid var(--dsw-alias-border-l1);border-radius:var(--dsw-radius-md);background:var(--dsw-alias-bg-base);padding:16px}\n.timeline-prompt-editor textarea{min-height:340px;margin-top:16px}\n.timeline-task-prompt{display:grid;gap:8px}\n.timeline-task-prompt .timeline-heading{margin:0;align-items:center}\n.timeline-task-prompt h2,.timeline-task-prompt>p{margin:0}\n.timeline-prompt-editor textarea::placeholder{color:var(--dsw-alias-label-secondary);opacity:.7}\n.timeline-prompt-foot{margin-top:10px;text-align:end;font-variant-numeric:tabular-nums}\n@container(max-width:720px){.timeline-config-layout{grid-template-columns:1fr;gap:24px}.timeline-level-list{grid-template-columns:repeat(auto-fit,minmax(min(100%,22em),1fr))}.timeline-prompt-editor textarea{min-height:260px}}\n@container(max-width:22em){.timeline-level-choice{grid-column:1/3}.timeline-period-input{grid-column:1/-1;grid-row:2}.timeline-level-row>.timeline-delete{grid-column:3;grid-row:1}}\n@media (hover: hover) {\n  .timeline-card-open:hover{background:var(--dsw-alias-interactive-bg-hover)!important;color:var(--dsw-alias-label-primary)!important}\n  .timeline-card-task:hover,.timeline-card-more:hover{background:var(--dsw-alias-interactive-bg-hover)}\n  .timeline-dock-bar:hover>.timeline-dock-highlight{opacity:1}\n  .timeline-dock .timeline-dock-toggle:hover:not(:disabled){background:transparent}\n  .timeline-dock-bar>.timeline-dock-remove:hover~.timeline-dock-highlight{opacity:0}\n  .timeline-progress[data-segmented]>[data-part]:hover{position:relative;z-index:1;filter:brightness(1.1);box-shadow:inset 0 0 0 1px var(--dsw-alias-label-primary)}\n  .dsh-timeline .timeline-task-action:hover{background:var(--dsw-alias-interactive-bg-hover)}\n  .dsh-timeline .timeline-playback:hover{background:color-mix(in srgb,currentColor 15%,transparent)}\n  .timeline-tree-picker select:hover{background:var(--dsw-alias-interactive-bg-hover)}\n  .dsh-timeline .timeline-icon-button:hover{background:var(--dsw-alias-bg-layer-1);color:var(--dsw-alias-label-primary)}\n  .timeline-task:hover{background:var(--dsw-alias-bg-layer-1)}\n  .timeline-block:hover{background:color-mix(in srgb,var(--timeline-level) 13%,var(--dsw-alias-bg-base))}\n  :is(.timeline-discussion-history,.timeline-task-history,.timeline-report-children)>summary:hover{color:var(--dsw-alias-label-primary);background:var(--dsw-alias-interactive-bg-hover)}\n  .timeline-report-link:hover{background:color-mix(in srgb,var(--timeline-level) 12%,var(--dsw-alias-bg-base))}\n  .timeline-option-help:hover{background:var(--dsw-alias-interactive-bg-hover);color:var(--dsw-alias-label-primary)}\n  .dsh-timeline .timeline-delete:hover{color:var(--dsw-alias-state-error-primary);background:color-mix(in srgb,currentColor 8%,transparent)}\n  .timeline-add-level:hover{border-color:var(--dsw-alias-link);color:var(--dsw-alias-link);background:var(--dsw-alias-bg-layer-1)}\n}\n@media(prefers-reduced-motion:reduce){:is(.dsh-timeline,.timeline-dock,.timeline-tool-update),:is(.dsh-timeline,.timeline-dock,.timeline-tool-update) *,:is(.dsh-timeline,.timeline-dock,.timeline-tool-update) *::before,:is(.dsh-timeline,.timeline-dock,.timeline-tool-update) *::after{animation:none!important;transition:none!important;scroll-behavior:auto!important}}\n\n/* taskline additions: fold badges on tree rows and the per-task fold list. */\n.timeline-fold-badge {\n  font-variant-numeric: tabular-nums;\n  opacity: 0.85;\n}\n\n.timeline-task-folds {\n  margin: 8px 0;\n}\n\n.timeline-task-folds ul {\n  list-style: none;\n  margin: 4px 0 0;\n  padding: 0;\n  display: flex;\n  flex-direction: column;\n  gap: 4px;\n}\n\n.timeline-fold-row {\n  display: flex;\n  align-items: center;\n  justify-content: space-between;\n  gap: 8px;\n  width: 100%;\n  border: none;\n  background: transparent;\n  color: inherit;\n  font: inherit;\n  text-align: left;\n  padding: 4px 6px;\n  border-radius: 6px;\n  cursor: pointer;\n}\n\n.timeline-fold-row:hover {\n  background: color-mix(in oklab, currentColor 8%, transparent);\n}\n\n.timeline-fold-row .timeline-fold-title {\n  overflow: hidden;\n  text-overflow: ellipsis;\n  white-space: nowrap;\n  font-size: 12px;\n}\n\n.timeline-fold-summary {\n  margin: 2px 0 4px;\n  padding: 6px 8px;\n  border-radius: 6px;\n  background: color-mix(in oklab, currentColor 6%, transparent);\n  font-size: 12px;\n  line-height: 1.45;\n  overflow-wrap: anywhere;\n}\n";
try { const el = document.createElement('style'); el.dataset.timelineSkin = 'taskline'; el.textContent = TIMELINE_CSS; document.head.appendChild(el); } catch {}
var __defProp = Object.defineProperty;
var __getOwnPropDesc = Object.getOwnPropertyDescriptor;
var __getOwnPropNames = Object.getOwnPropertyNames;
var __hasOwnProp = Object.prototype.hasOwnProperty;
var __export = (target, all) => {
  for (var name2 in all)
    __defProp(target, name2, { get: all[name2], enumerable: true });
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

// packages/dsh-taskline-ui/src/client/cover.tsx
var cover_exports = {};
__export(cover_exports, {
  apply: () => apply,
  inject: () => inject,
  name: () => name
});
module.exports = __toCommonJS(cover_exports);
var import_react12 = require("react");
var import_dsh_client_store2 = require("@deepseek-ai/dsh-client-store");

// packages/dsh-taskline-ui/src/client/timeline/Panel.tsx
var import_react11 = require("react");

// packages/dsh-taskline-ui/src/client/timeline/core/policy.ts
var TIMELINE_CONFIG_ID = "timeline-experimental";
var MINUTE_MS = 6e4;
var defaultReportCadence = { intervalMs: 15 * MINUTE_MS, rollupFactors: [4, 4] };
var HISTORY_MS = 7 * 24 * 60 * MINUTE_MS;
var outputLanguages = ["en", "zh-CN", "ja", "es", "fr", "de", "ru", "pt"];
var languages = ["ui", "chat", ...outputLanguages];
function minuteAt(time) {
  return Math.floor(time / MINUTE_MS) * MINUTE_MS;
}

// packages/dsh-taskline-ui/src/client/timeline/store.ts
var import_dsh_client_store = require("@deepseek-ai/dsh-client-store");
var emptyDraft = { open: false, text: "", id: null, busy: false, messageKey: null };
function createViewStore() {
  return (0, import_dsh_client_store.defineStore)({
    init: () => ({
      tree: null,
      collapsed: {},
      zoom: null,
      level: null,
      scrollMs: 0,
      scrollLeft: 0,
      anchor: null,
      historyReport: void 0,
      tab: "tasks",
      historyOpen: false,
      details: { tasks: [], timeline: [] },
      drafts: {}
    }),
    actions: {
      open: (state, tree, task2) => {
        state.tree = tree;
        state.tab = "tasks";
        state.details.tasks = task2 === void 0 ? [] : [{ target: { kind: "task", tree, task: task2 }, scrollTop: 0 }];
      },
      forgetTree: (state, tree) => {
        if (state.tree === tree) state.tree = null;
        for (const tab of ["tasks", "timeline"]) {
          state.details[tab] = state.details[tab].filter(
            ({ target }) => target.kind !== "task" || target.tree !== tree
          );
        }
      },
      update: (state, patch) => {
        Object.assign(state, patch);
      },
      draft: (state, key, patch) => {
        state.drafts = { ...state.drafts, [key]: { ...emptyDraft, ...state.drafts[key], ...patch } };
      },
      toggle: (state, tree, id2) => {
        const collapsed = Object.hasOwn(state.collapsed, tree) ? state.collapsed[tree] : void 0;
        state.collapsed = {
          ...state.collapsed,
          [tree]: collapsed?.includes(id2) ? collapsed.filter((item) => item !== id2) : [...collapsed ?? [], id2]
        };
      }
    }
  });
}

// packages/dsh-taskline-ui/src/client/timeline/Schedule.tsx
var import_react = require("react");
var import_client = require("@deepseek-ai/dsh-client-ui-primitives/client");

// packages/dsh-taskline-ui/src/client/timeline/core/periods.ts
var import_zod = require("zod");
var periodPolicy = import_zod.z.array(import_zod.z.number().positive().max(864e5)).min(1).max(5);
function savedPeriod(report) {
  try {
    const values = periodPolicy.parse(JSON.parse(report.policy));
    if (report.level >= values.length) return void 0;
    return values.slice(0, report.level + 1).reduce((period, factor) => Math.round(period * factor));
  } catch {
    return void 0;
  }
}
function reportPeriods(policy) {
  const periods = [policy.intervalMs];
  let period = policy.intervalMs;
  for (const factor of policy.rollupFactors) {
    period = Math.round(period * factor);
    periods.push(period);
  }
  return periods;
}
function formatPeriod(ms) {
  const [unit, size] = ms >= 864e5 ? ["d", 864e5] : ms >= 36e5 ? ["h", 36e5] : ms >= 6e4 ? ["m", 6e4] : ["s", 1e3];
  return `${Number((ms / size).toFixed(2))}${unit}`;
}
function formatDuration(ms) {
  const seconds2 = Math.max(0, Math.floor(ms / 1e3));
  if (seconds2 < 60) return `${seconds2}s`;
  if (seconds2 < 3600) return `${Math.floor(seconds2 / 60)}m ${seconds2 % 60}s`;
  return `${Math.floor(seconds2 / 3600)}h ${Math.floor(seconds2 % 3600 / 60)}m`;
}

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/interval.js
var t0 = /* @__PURE__ */ new Date();
var t1 = /* @__PURE__ */ new Date();
function timeInterval(floori, offseti, count, field) {
  function interval(date) {
    return floori(date = arguments.length === 0 ? /* @__PURE__ */ new Date() : /* @__PURE__ */ new Date(+date)), date;
  }
  interval.floor = (date) => {
    return floori(date = /* @__PURE__ */ new Date(+date)), date;
  };
  interval.ceil = (date) => {
    return floori(date = new Date(date - 1)), offseti(date, 1), floori(date), date;
  };
  interval.round = (date) => {
    const d0 = interval(date), d1 = interval.ceil(date);
    return date - d0 < d1 - date ? d0 : d1;
  };
  interval.offset = (date, step) => {
    return offseti(date = /* @__PURE__ */ new Date(+date), step == null ? 1 : Math.floor(step)), date;
  };
  interval.range = (start, stop, step) => {
    const range = [];
    start = interval.ceil(start);
    step = step == null ? 1 : Math.floor(step);
    if (!(start < stop) || !(step > 0)) return range;
    let previous;
    do
      range.push(previous = /* @__PURE__ */ new Date(+start)), offseti(start, step), floori(start);
    while (previous < start && start < stop);
    return range;
  };
  interval.filter = (test) => {
    return timeInterval((date) => {
      if (date >= date) while (floori(date), !test(date)) date.setTime(date - 1);
    }, (date, step) => {
      if (date >= date) {
        if (step < 0) while (++step <= 0) {
          while (offseti(date, -1), !test(date)) {
          }
        }
        else while (--step >= 0) {
          while (offseti(date, 1), !test(date)) {
          }
        }
      }
    });
  };
  if (count) {
    interval.count = (start, end) => {
      t0.setTime(+start), t1.setTime(+end);
      floori(t0), floori(t1);
      return Math.floor(count(t0, t1));
    };
    interval.every = (step) => {
      step = Math.floor(step);
      return !isFinite(step) || !(step > 0) ? null : !(step > 1) ? interval : interval.filter(field ? (d) => field(d) % step === 0 : (d) => interval.count(0, d) % step === 0);
    };
  }
  return interval;
}

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/millisecond.js
var millisecond = timeInterval(() => {
}, (date, step) => {
  date.setTime(+date + step);
}, (start, end) => {
  return end - start;
});
millisecond.every = (k) => {
  k = Math.floor(k);
  if (!isFinite(k) || !(k > 0)) return null;
  if (!(k > 1)) return millisecond;
  return timeInterval((date) => {
    date.setTime(Math.floor(date / k) * k);
  }, (date, step) => {
    date.setTime(+date + step * k);
  }, (start, end) => {
    return (end - start) / k;
  });
};
var milliseconds = millisecond.range;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/duration.js
var durationSecond = 1e3;
var durationMinute = durationSecond * 60;
var durationHour = durationMinute * 60;
var durationDay = durationHour * 24;
var durationWeek = durationDay * 7;
var durationMonth = durationDay * 30;
var durationYear = durationDay * 365;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/second.js
var second = timeInterval((date) => {
  date.setTime(date - date.getMilliseconds());
}, (date, step) => {
  date.setTime(+date + step * durationSecond);
}, (start, end) => {
  return (end - start) / durationSecond;
}, (date) => {
  return date.getUTCSeconds();
});
var seconds = second.range;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/minute.js
var timeMinute = timeInterval((date) => {
  date.setTime(date - date.getMilliseconds() - date.getSeconds() * durationSecond);
}, (date, step) => {
  date.setTime(+date + step * durationMinute);
}, (start, end) => {
  return (end - start) / durationMinute;
}, (date) => {
  return date.getMinutes();
});
var timeMinutes = timeMinute.range;
var utcMinute = timeInterval((date) => {
  date.setUTCSeconds(0, 0);
}, (date, step) => {
  date.setTime(+date + step * durationMinute);
}, (start, end) => {
  return (end - start) / durationMinute;
}, (date) => {
  return date.getUTCMinutes();
});
var utcMinutes = utcMinute.range;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/hour.js
var timeHour = timeInterval((date) => {
  date.setTime(date - date.getMilliseconds() - date.getSeconds() * durationSecond - date.getMinutes() * durationMinute);
}, (date, step) => {
  date.setTime(+date + step * durationHour);
}, (start, end) => {
  return (end - start) / durationHour;
}, (date) => {
  return date.getHours();
});
var timeHours = timeHour.range;
var utcHour = timeInterval((date) => {
  date.setUTCMinutes(0, 0, 0);
}, (date, step) => {
  date.setTime(+date + step * durationHour);
}, (start, end) => {
  return (end - start) / durationHour;
}, (date) => {
  return date.getUTCHours();
});
var utcHours = utcHour.range;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/day.js
var timeDay = timeInterval(
  (date) => date.setHours(0, 0, 0, 0),
  (date, step) => date.setDate(date.getDate() + step),
  (start, end) => (end - start - (end.getTimezoneOffset() - start.getTimezoneOffset()) * durationMinute) / durationDay,
  (date) => date.getDate() - 1
);
var timeDays = timeDay.range;
var utcDay = timeInterval((date) => {
  date.setUTCHours(0, 0, 0, 0);
}, (date, step) => {
  date.setUTCDate(date.getUTCDate() + step);
}, (start, end) => {
  return (end - start) / durationDay;
}, (date) => {
  return date.getUTCDate() - 1;
});
var utcDays = utcDay.range;
var unixDay = timeInterval((date) => {
  date.setUTCHours(0, 0, 0, 0);
}, (date, step) => {
  date.setUTCDate(date.getUTCDate() + step);
}, (start, end) => {
  return (end - start) / durationDay;
}, (date) => {
  return Math.floor(date / durationDay);
});
var unixDays = unixDay.range;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/week.js
function timeWeekday(i) {
  return timeInterval((date) => {
    date.setDate(date.getDate() - (date.getDay() + 7 - i) % 7);
    date.setHours(0, 0, 0, 0);
  }, (date, step) => {
    date.setDate(date.getDate() + step * 7);
  }, (start, end) => {
    return (end - start - (end.getTimezoneOffset() - start.getTimezoneOffset()) * durationMinute) / durationWeek;
  });
}
var timeSunday = timeWeekday(0);
var timeMonday = timeWeekday(1);
var timeTuesday = timeWeekday(2);
var timeWednesday = timeWeekday(3);
var timeThursday = timeWeekday(4);
var timeFriday = timeWeekday(5);
var timeSaturday = timeWeekday(6);
var timeSundays = timeSunday.range;
var timeMondays = timeMonday.range;
var timeTuesdays = timeTuesday.range;
var timeWednesdays = timeWednesday.range;
var timeThursdays = timeThursday.range;
var timeFridays = timeFriday.range;
var timeSaturdays = timeSaturday.range;
function utcWeekday(i) {
  return timeInterval((date) => {
    date.setUTCDate(date.getUTCDate() - (date.getUTCDay() + 7 - i) % 7);
    date.setUTCHours(0, 0, 0, 0);
  }, (date, step) => {
    date.setUTCDate(date.getUTCDate() + step * 7);
  }, (start, end) => {
    return (end - start) / durationWeek;
  });
}
var utcSunday = utcWeekday(0);
var utcMonday = utcWeekday(1);
var utcTuesday = utcWeekday(2);
var utcWednesday = utcWeekday(3);
var utcThursday = utcWeekday(4);
var utcFriday = utcWeekday(5);
var utcSaturday = utcWeekday(6);
var utcSundays = utcSunday.range;
var utcMondays = utcMonday.range;
var utcTuesdays = utcTuesday.range;
var utcWednesdays = utcWednesday.range;
var utcThursdays = utcThursday.range;
var utcFridays = utcFriday.range;
var utcSaturdays = utcSaturday.range;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/month.js
var timeMonth = timeInterval((date) => {
  date.setDate(1);
  date.setHours(0, 0, 0, 0);
}, (date, step) => {
  date.setMonth(date.getMonth() + step);
}, (start, end) => {
  return end.getMonth() - start.getMonth() + (end.getFullYear() - start.getFullYear()) * 12;
}, (date) => {
  return date.getMonth();
});
var timeMonths = timeMonth.range;
var utcMonth = timeInterval((date) => {
  date.setUTCDate(1);
  date.setUTCHours(0, 0, 0, 0);
}, (date, step) => {
  date.setUTCMonth(date.getUTCMonth() + step);
}, (start, end) => {
  return end.getUTCMonth() - start.getUTCMonth() + (end.getUTCFullYear() - start.getUTCFullYear()) * 12;
}, (date) => {
  return date.getUTCMonth();
});
var utcMonths = utcMonth.range;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/year.js
var timeYear = timeInterval((date) => {
  date.setMonth(0, 1);
  date.setHours(0, 0, 0, 0);
}, (date, step) => {
  date.setFullYear(date.getFullYear() + step);
}, (start, end) => {
  return end.getFullYear() - start.getFullYear();
}, (date) => {
  return date.getFullYear();
});
timeYear.every = (k) => {
  return !isFinite(k = Math.floor(k)) || !(k > 0) ? null : timeInterval((date) => {
    date.setFullYear(Math.floor(date.getFullYear() / k) * k);
    date.setMonth(0, 1);
    date.setHours(0, 0, 0, 0);
  }, (date, step) => {
    date.setFullYear(date.getFullYear() + step * k);
  });
};
var timeYears = timeYear.range;
var utcYear = timeInterval((date) => {
  date.setUTCMonth(0, 1);
  date.setUTCHours(0, 0, 0, 0);
}, (date, step) => {
  date.setUTCFullYear(date.getUTCFullYear() + step);
}, (start, end) => {
  return end.getUTCFullYear() - start.getUTCFullYear();
}, (date) => {
  return date.getUTCFullYear();
});
utcYear.every = (k) => {
  return !isFinite(k = Math.floor(k)) || !(k > 0) ? null : timeInterval((date) => {
    date.setUTCFullYear(Math.floor(date.getUTCFullYear() / k) * k);
    date.setUTCMonth(0, 1);
    date.setUTCHours(0, 0, 0, 0);
  }, (date, step) => {
    date.setUTCFullYear(date.getUTCFullYear() + step * k);
  });
};
var utcYears = utcYear.range;

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-array@3.2.4/node_modules/d3-array/src/ascending.js
function ascending(a, b) {
  return a == null || b == null ? NaN : a < b ? -1 : a > b ? 1 : a >= b ? 0 : NaN;
}

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-array@3.2.4/node_modules/d3-array/src/descending.js
function descending(a, b) {
  return a == null || b == null ? NaN : b < a ? -1 : b > a ? 1 : b >= a ? 0 : NaN;
}

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-array@3.2.4/node_modules/d3-array/src/bisector.js
function bisector(f) {
  let compare1, compare2, delta;
  if (f.length !== 2) {
    compare1 = ascending;
    compare2 = (d, x) => ascending(f(d), x);
    delta = (d, x) => f(d) - x;
  } else {
    compare1 = f === ascending || f === descending ? f : zero;
    compare2 = f;
    delta = f;
  }
  function left(a, x, lo = 0, hi = a.length) {
    if (lo < hi) {
      if (compare1(x, x) !== 0) return hi;
      do {
        const mid = lo + hi >>> 1;
        if (compare2(a[mid], x) < 0) lo = mid + 1;
        else hi = mid;
      } while (lo < hi);
    }
    return lo;
  }
  function right(a, x, lo = 0, hi = a.length) {
    if (lo < hi) {
      if (compare1(x, x) !== 0) return hi;
      do {
        const mid = lo + hi >>> 1;
        if (compare2(a[mid], x) <= 0) lo = mid + 1;
        else hi = mid;
      } while (lo < hi);
    }
    return lo;
  }
  function center(a, x, lo = 0, hi = a.length) {
    const i = left(a, x, lo, hi - 1);
    return i > lo && delta(a[i - 1], x) > -delta(a[i], x) ? i - 1 : i;
  }
  return { left, center, right };
}
function zero() {
  return 0;
}

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-array@3.2.4/node_modules/d3-array/src/ticks.js
var e10 = Math.sqrt(50);
var e5 = Math.sqrt(10);
var e2 = Math.sqrt(2);
function tickSpec(start, stop, count) {
  const step = (stop - start) / Math.max(0, count), power = Math.floor(Math.log10(step)), error = step / Math.pow(10, power), factor = error >= e10 ? 10 : error >= e5 ? 5 : error >= e2 ? 2 : 1;
  let i1, i2, inc;
  if (power < 0) {
    inc = Math.pow(10, -power) / factor;
    i1 = Math.round(start * inc);
    i2 = Math.round(stop * inc);
    if (i1 / inc < start) ++i1;
    if (i2 / inc > stop) --i2;
    inc = -inc;
  } else {
    inc = Math.pow(10, power) * factor;
    i1 = Math.round(start / inc);
    i2 = Math.round(stop / inc);
    if (i1 * inc < start) ++i1;
    if (i2 * inc > stop) --i2;
  }
  if (i2 < i1 && 0.5 <= count && count < 2) return tickSpec(start, stop, count * 2);
  return [i1, i2, inc];
}
function tickIncrement(start, stop, count) {
  stop = +stop, start = +start, count = +count;
  return tickSpec(start, stop, count)[2];
}
function tickStep(start, stop, count) {
  stop = +stop, start = +start, count = +count;
  const reverse = stop < start, inc = reverse ? tickIncrement(stop, start, count) : tickIncrement(start, stop, count);
  return (reverse ? -1 : 1) * (inc < 0 ? 1 / -inc : inc);
}

// ../../../../../../../deepseek-harness/node_modules/.pnpm/d3-time@3.1.0/node_modules/d3-time/src/ticks.js
function ticker(year, month, week, day, hour2, minute) {
  const tickIntervals = [
    [second, 1, durationSecond],
    [second, 5, 5 * durationSecond],
    [second, 15, 15 * durationSecond],
    [second, 30, 30 * durationSecond],
    [minute, 1, durationMinute],
    [minute, 5, 5 * durationMinute],
    [minute, 15, 15 * durationMinute],
    [minute, 30, 30 * durationMinute],
    [hour2, 1, durationHour],
    [hour2, 3, 3 * durationHour],
    [hour2, 6, 6 * durationHour],
    [hour2, 12, 12 * durationHour],
    [day, 1, durationDay],
    [day, 2, 2 * durationDay],
    [week, 1, durationWeek],
    [month, 1, durationMonth],
    [month, 3, 3 * durationMonth],
    [year, 1, durationYear]
  ];
  function ticks2(start, stop, count) {
    const reverse = stop < start;
    if (reverse) [start, stop] = [stop, start];
    const interval = count && typeof count.range === "function" ? count : tickInterval(start, stop, count);
    const ticks3 = interval ? interval.range(start, +stop + 1) : [];
    return reverse ? ticks3.reverse() : ticks3;
  }
  function tickInterval(start, stop, count) {
    const target = Math.abs(stop - start) / count;
    const i = bisector(([, , step2]) => step2).right(tickIntervals, target);
    if (i === tickIntervals.length) return year.every(tickStep(start / durationYear, stop / durationYear, count));
    if (i === 0) return millisecond.every(Math.max(tickStep(start, stop, count), 1));
    const [t, step] = tickIntervals[target / tickIntervals[i - 1][2] < tickIntervals[i][2] / target ? i - 1 : i];
    return t.every(step);
  }
  return [ticks2, tickInterval];
}
var [utcTicks, utcTickInterval] = ticker(utcYear, utcMonth, utcSunday, unixDay, utcHour, utcMinute);
var [timeTicks, timeTickInterval] = ticker(timeYear, timeMonth, timeSunday, timeDay, timeHour, timeMinute);

// packages/dsh-taskline-ui/src/client/timeline/TimeScale.ts
var TimeScale = class {
  constructor(anchor, pixelsPerHour) {
    this.anchor = anchor;
    this.start = anchor - HISTORY_MS;
    this.height = HISTORY_MS / 36e5 * pixelsPerHour;
  }
  anchor;
  start;
  /** Full pixel height of the visible history window. */
  height;
  clampTime(time) {
    return Math.max(this.start, Math.min(this.anchor, time));
  }
  /**
   * Map a wall clock timestamp to the shared vertical axis.
   * @param time - wall clock timestamp in milliseconds.
   * @returns vertical position in pixels.
   */
  position(time) {
    return this.height * (1 - (this.clampTime(time) - this.start) / HISTORY_MS);
  }
  /**
   * Map a vertical offset back to wall clock time.
   * @param position - vertical offset in pixels.
   * @returns wall clock timestamp in milliseconds.
   */
  time(position) {
    const fraction = position / this.height;
    return this.clampTime(this.anchor * (1 - fraction) + this.start * fraction);
  }
  /**
   * Keep the grid at minute resolution, including empty spans between reports.
   * @param top - first visible pixel on the axis.
   * @param height - visible height of the axis in pixels.
   * @param spacing - desired distance between tick labels in pixels.
   * @returns visible calendar ticks in time order.
   */
  ticks(top, height, spacing) {
    let previous = -Infinity;
    return timeTicks(new Date(this.time(top)), new Date(this.time(top + height)), Math.max(1, height / spacing)).filter((value) => Number(value) % MINUTE_MS === 0).sort((a, b) => Number(b) - Number(a)).filter((value) => {
      const position = this.position(Number(value));
      if (position - previous < spacing * 0.65) return false;
      previous = position;
      return true;
    });
  }
};

// packages/dsh-taskline-ui/src/client/timeline/Schedule.tsx
var import_jsx_runtime = require("react/jsx-runtime");
var hour = 36e5;
function scaleAt(zoom, scales) {
  const position = Math.max(0, Math.min(scales.length - 1, zoom));
  const lower = Math.floor(position);
  const start = scales[lower];
  const end = scales[Math.ceil(position)];
  return start * (end / start) ** (position - lower);
}
function zoomFor(pixels, scales) {
  const upper = scales.findIndex((value) => value >= pixels);
  if (upper <= 0) return upper === 0 ? 0 : scales.length - 1;
  const low = scales[upper - 1];
  const high = scales[upper];
  return upper - 1 + Math.log(pixels / low) / Math.log(high / low);
}
function Schedule({ view, cadence, state, now, update, openReport, t, locale = "en" }) {
  const scroll = (0, import_react.useRef)(null);
  const horizontal = (0, import_react.useRef)(null);
  const fontMetric = (0, import_react.useRef)(null);
  const [viewport, setViewport] = (0, import_react.useState)(420);
  const [fontSize, setFontSize] = (0, import_react.useState)(13);
  const [frameInset, setFrameInset] = (0, import_react.useState)(null);
  const clock = minuteAt(now);
  const liveAnchor = view.reports.reduce(
    (latest2, report) => report.end < clock + MINUTE_MS ? Math.max(latest2, report.end) : latest2,
    clock
  );
  const anchor = state.anchor ?? liveAnchor;
  const pastLiveWindow = anchor <= liveAnchor - HISTORY_MS;
  const scales = (0, import_react.useMemo)(() => [2, 24, 120, 360, 1200, 3600, viewport * 60], [viewport]);
  const configured = reportPeriods(cadence);
  const spans = Array.from(
    { length: view.reports.reduce((count, report) => Math.max(count, report.level + 1), configured.length) },
    (_, index) => {
      const saved = view.reports.findLast((report) => report.level === index);
      return configured[index] ?? (saved && savedPeriod(saved)) ?? MINUTE_MS;
    }
  );
  const blocks = (0, import_react.useMemo)(() => [...view.reports].sort((a, b) => b.end - a.end), [view.reports]);
  const available = blocks.filter((report) => report.end > anchor - HISTORY_MS && report.start < anchor);
  const latest = blocks.find((report) => report.end <= liveAnchor);
  const lastReceived = view.reports.at(-1)?.id ?? null;
  const newReports = state.historyReport !== void 0 && state.historyReport !== lastReceived && lastReceived !== null;
  const historyReport = state.anchor === null ? lastReceived : state.historyReport;
  const firstLevel = Math.max(
    0,
    spans.findIndex((_, index) => available.some((report) => report.level === index))
  );
  const canCollapse = spans.length > 1;
  const level = state.level === "all" && canCollapse ? null : typeof state.level === "number" && state.level >= 0 && state.level < spans.length ? state.level : firstLevel;
  const windowFor = (index, target, at = anchor, near = at - state.scrollMs) => {
    const candidates = blocks.filter(
      (report) => report.level === index && report.end > at - HISTORY_MS && report.start < at
    );
    const distance = (report) => Math.max(report.start - near, near - report.end, 0);
    const nearest = target ?? candidates.reduce(
      (best, report) => best === void 0 || distance(report) < distance(best) ? report : best,
      void 0
    );
    const position2 = candidates.findIndex((report) => report === nearest);
    const first = Math.max(0, Math.min(position2 - 1, candidates.length - 3));
    const durations = candidates.slice(first, first + 3).map((report) => report.end - report.start).sort((a, b) => a - b);
    const span = spans[index];
    const typical = Math.max(MINUTE_MS, target === void 0 ? durations[Math.floor(durations.length / 2)] ?? span : target.end - target.start);
    const fitted = viewport * hour / (typical * 4);
    const readable = target === void 0 || target.end - target.start >= MINUTE_MS ? 0 : fontSize * 8 * hour / Math.max(1, target.end - target.start);
    const density = Math.max(
      viewport / (HISTORY_MS / hour),
      Math.min(viewport * 60, Math.max(fitted, readable))
    );
    const next = new TimeScale(at, density);
    const offset2 = Math.max(
      0,
      Math.min(next.height - viewport, next.position(nearest?.end ?? at) - viewport * 0.08)
    );
    return { zoom: zoomFor(density, scales), scrollMs: at - next.time(offset2) };
  };
  const initial = state.zoom === null ? windowFor(level ?? firstLevel) : { zoom: state.zoom, scrollMs: state.scrollMs };
  const { zoom, scrollMs } = initial;
  const pixelsPerHour = Math.max(scaleAt(zoom, scales), viewport / (HISTORY_MS / hour));
  const scale = (0, import_react.useMemo)(() => new TimeScale(anchor, pixelsPerHour), [anchor, pixelsPerHour]);
  const height = Math.max(viewport, scale.height);
  const followLatest = state.anchor === null && state.zoom !== null && state.scrollMs > 0;
  const position = followLatest ? scale.position(available[0]?.end ?? anchor) - viewport * 0.08 : scale.position(anchor - scrollMs);
  const offset = Math.max(0, Math.min(height - viewport, position));
  const columns = `52px ${spans.map((_, index) => `minmax(48px, ${index === level ? 12 : 1}fr)`).join(" ")}`;
  const upper = scale.time(Math.max(0, offset - viewport));
  const lower = scale.time(offset + viewport * 2);
  const reports = available.filter(
    (report) => report.level < spans.length && report.end >= lower && report.start <= upper
  );
  const major = scale.ticks(Math.max(0, offset - viewport), viewport * 3, fontSize * 8);
  const majorTimes = new Set(major.map(Number));
  const minor = scale.ticks(Math.max(0, offset - viewport), viewport * 3, fontSize * 3).filter(
    (tick) => !majorTimes.has(Number(tick)) && major.every(
      (value) => Math.abs(scale.position(Number(value)) - scale.position(Number(tick))) > fontSize * 1.6
    )
  );
  const time = (value, precise = false) => new Date(value).toLocaleString(locale, {
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
    ...precise ? { second: "2-digit" } : {}
  });
  const tickLabel = (value) => new Date(value).toLocaleString(locale, {
    ...new Date(value).toDateString() !== new Date(anchor).toDateString() || viewport / pixelsPerHour * hour >= 864e5 ? { month: "short", day: "numeric" } : {},
    ...viewport / pixelsPerHour * hour >= 864e5 ? {} : { hour: "2-digit", minute: "2-digit" }
  });
  (0, import_react.useLayoutEffect)(() => {
    const element = scroll.current;
    const metric = fontMetric.current;
    const measure = () => {
      if (element.clientHeight > 0) setViewport(element.clientHeight);
      setFrameInset(element.offsetWidth - element.clientWidth);
      const size = metric.getBoundingClientRect().height;
      if (size > 0) setFontSize(size);
    };
    measure();
    const observer = typeof ResizeObserver === "undefined" ? void 0 : new ResizeObserver(measure);
    observer?.observe(element);
    observer?.observe(metric);
    return () => observer?.disconnect();
  }, []);
  (0, import_react.useLayoutEffect)(() => {
    if (horizontal.current !== null && frameInset !== null) horizontal.current.scrollLeft = state.scrollLeft;
  }, [frameInset, state.scrollLeft, spans.length]);
  (0, import_react.useLayoutEffect)(() => {
    if (scroll.current !== null && Math.abs(scroll.current.scrollTop - offset) > 0.5)
      scroll.current.scrollTop = offset;
  }, [offset]);
  (0, import_react.useEffect)(() => {
    if (state.zoom === null && available.length > 0) update({ zoom, scrollMs });
  }, [state.zoom, available.length, zoom, scrollMs, update]);
  const zoomAt = (value, pointer, scrollTop) => {
    const zoom2 = Math.max(0, Math.min(scales.length - 1, value));
    const nextScale = Math.max(scaleAt(zoom2, scales), viewport / (HISTORY_MS / hour));
    const atPointer = scale.time(scrollTop + pointer);
    const next = new TimeScale(anchor, nextScale);
    const nextOffset = Math.max(
      0,
      Math.min(Math.max(0, next.height - viewport), next.position(atPointer) - pointer)
    );
    const pinned = state.anchor !== null || nextOffset > 0;
    update({
      zoom: zoom2,
      anchor: pinned ? anchor : null,
      historyReport: pinned ? historyReport : void 0,
      scrollMs: anchor - next.time(nextOffset)
    });
  };
  const focus = (index, target) => {
    const nextAnchor = target === void 0 && !pastLiveWindow ? liveAnchor : anchor;
    const fitted = windowFor(index, target, nextAnchor, scale.time(offset + viewport * 0.35));
    const pinned = state.anchor !== null || fitted.scrollMs > 0;
    update({
      level: index,
      ...fitted,
      anchor: pinned ? nextAnchor : null,
      historyReport: pinned ? historyReport : void 0
    });
  };
  (0, import_react.useEffect)(() => {
    const element = scroll.current;
    const wheel = (event) => {
      if (!event.ctrlKey && !event.metaKey || event.deltaY === 0) return;
      event.preventDefault();
      const delta = event.deltaY * (event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? viewport : 1);
      zoomAt(
        zoom - Math.max(-240, Math.min(240, delta)) / 300,
        Math.max(0, Math.min(viewport, event.clientY - element.getBoundingClientRect().top)),
        element.scrollTop
      );
    };
    element.addEventListener("wheel", wheel, { passive: false });
    return () => {
      element.removeEventListener("wheel", wheel);
    };
  });
  const ticks2 = (values, kind) => values.map((tick) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
    "div",
    {
      className: `timeline-tick timeline-tick-${kind}`,
      "data-tick": Number(tick),
      style: { top: scale.position(Number(tick)) },
      children: /* @__PURE__ */ (0, import_jsx_runtime.jsx)("time", { children: tickLabel(Number(tick)) })
    },
    `${kind}-${Number(tick)}`
  ));
  const returnToNow = (0, import_react.useCallback)(() => {
    scroll.current?.focus({ preventScroll: true });
    update({ anchor: null, historyReport: void 0, scrollMs: 0, zoom });
  }, [update, zoom]);
  const jumpToLatest = (0, import_react.useCallback)(() => {
    if (latest === void 0) return;
    update({
      level: latest.level,
      anchor: Math.max(latest.end, latest.start + 1),
      historyReport,
      scrollMs: 0,
      zoom: null
    });
    scroll.current?.focus({ preventScroll: true });
  }, [historyReport, latest, update]);
  const returnLabel = t(newReports ? "returnNowNewReports" : "returnNow");
  return /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("section", { className: "timeline-schedule", "aria-label": t("reports"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "timeline-muted timeline-scroll-hint", children: t("scrollHint") }),
    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "timeline-viewport", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { ref: fontMetric, className: "timeline-font-metric", "aria-hidden": "true" }),
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
        "div",
        {
          ref: horizontal,
          className: "timeline-table-scroll",
          onScroll: (event) => {
            const scrollLeft = event.currentTarget.scrollLeft;
            if (scrollLeft !== state.scrollLeft) update({ scrollLeft });
          },
          children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { style: { minWidth: 52 + spans.length * 48 + (frameInset ?? 0) }, children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
              "div",
              {
                className: "timeline-column-headers",
                style: { gridTemplateColumns: columns },
                role: "group",
                "aria-label": t("hierarchy"),
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "timeline-ruler-heading", children: t("time") }),
                  spans.map((span, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                    "button",
                    {
                      "data-level": index,
                      "data-history": index >= configured.length,
                      "aria-description": index >= configured.length ? t("savedPeriod") : void 0,
                      "aria-pressed": level === index,
                      "aria-label": `${formatPeriod(span)} ${t("column")}`,
                      title: canCollapse && level === index ? t("equalColumns") : void 0,
                      onClick: () => {
                        if (canCollapse && level === index) update({ level: "all" });
                        else focus(index);
                      },
                      children: [
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "timeline-level-dot", "aria-hidden": "true" }),
                        /* @__PURE__ */ (0, import_jsx_runtime.jsx)("strong", { children: formatPeriod(span) })
                      ]
                    },
                    index
                  ))
                ]
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
              "div",
              {
                ref: scroll,
                className: "timeline-scroll",
                "aria-label": t("history"),
                tabIndex: 0,
                onKeyDown: (event) => {
                  if (event.key === "+" || event.key === "=" || event.key === "-") {
                    event.preventDefault();
                    zoomAt(zoom + (event.key === "-" ? -1 : 1), viewport / 2, event.currentTarget.scrollTop);
                  }
                },
                onScroll: (event) => {
                  if (Math.abs(event.currentTarget.scrollTop - offset) < 1) return;
                  const scrollMs2 = anchor - scale.time(event.currentTarget.scrollTop);
                  const pinned = scrollMs2 > 0 || pastLiveWindow;
                  update({ zoom, scrollMs: scrollMs2, anchor: pinned ? anchor : null, historyReport: pinned ? historyReport : void 0 });
                },
                children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "timeline-canvas", style: { height }, children: [
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "timeline-now", children: [
                    state.anchor === null ? t("now") : t("history"),
                    " \xB7 ",
                    time(anchor)
                  ] }),
                  ticks2(minor, "minor"),
                  ticks2(major, "major"),
                  /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "timeline-columns", style: { gridTemplateColumns: columns }, children: [
                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", {}),
                    spans.map((_, index) => /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                      "div",
                      {
                        className: "timeline-column",
                        "data-level": index,
                        "data-focused": level === index,
                        children: reports.filter((report) => report.level === index).map((report) => {
                          const { start, end } = report;
                          const [excerpt] = report.summary.progress;
                          const top = scale.position(Math.min(anchor, end));
                          const size = Math.max(1, Math.min(height, scale.position(start)) - top);
                          const contentTop = Math.max(0, offset - top);
                          const visibleSize = Math.max(
                            0,
                            Math.min(top + size, offset + viewport) - Math.max(top, offset)
                          );
                          const timeHeight = fontSize * 0.8 * 1.4;
                          const lines = Math.floor((visibleSize - 14 - timeHeight - 4) / (fontSize * 1.5));
                          const density = lines > 0 ? "full" : visibleSize >= fontSize * 1.5 + 4 ? "compact" : "bar";
                          const needsFocus = report.level !== level || density === "bar" && zoom < zoomFor(fontSize * 8 * hour / Math.max(1, end - start), scales) - 1e-3;
                          return /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                            "button",
                            {
                              className: "timeline-block",
                              "data-report-id": report.id,
                              "data-report-start": start,
                              "data-source": report.source,
                              "data-level": report.level,
                              "data-density": density,
                              "data-needs-focus": needsFocus || void 0,
                              "aria-label": `${t(needsFocus ? "showReport" : "openReport")}: ${time(start, end - start < MINUTE_MS)} \u2013 ${time(end, end - start < MINUTE_MS)}: ${excerpt}`,
                              style: { top, height: size },
                              onClick: () => {
                                if (needsFocus) focus(report.level, report);
                                else openReport(report.id);
                              },
                              children: /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
                                "span",
                                {
                                  className: "timeline-block-content",
                                  style: {
                                    top: contentTop,
                                    height: density === "bar" ? Math.max(1, visibleSize) : void 0
                                  },
                                  children: [
                                    /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "timeline-block-open", "aria-hidden": "true", children: [
                                      t(needsFocus ? "showShort" : "openShort"),
                                      " \u2197"
                                    ] }),
                                    /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { className: "timeline-block-mark", "aria-hidden": "true", children: "\u22EF" }),
                                    density !== "full" ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("span", { className: "timeline-block-time", children: [
                                      new Date(end).toLocaleTimeString(locale, {
                                        hour: "2-digit",
                                        minute: "2-digit"
                                      }),
                                      " ",
                                      "\xB7 ",
                                      end - start < 1e3 ? t("underSecond") : formatDuration(end - start)
                                    ] }),
                                    density === "bar" ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(
                                      "span",
                                      {
                                        className: "timeline-block-copy",
                                        style: { WebkitLineClamp: Math.max(1, lines) },
                                        children: excerpt
                                      }
                                    )
                                  ]
                                }
                              )
                            },
                            report.id
                          );
                        })
                      },
                      index
                    ))
                  ] })
                ] })
              }
            )
          ] })
        }
      ),
      state.anchor === null && offset <= 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsxs)(
        import_client.Button,
        {
          className: "timeline-return-now",
          onClick: returnToNow,
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime.jsx)("span", { "aria-hidden": "true", children: "\u2191" }),
            returnLabel
          ]
        }
      )
    ] }),
    available.length === 0 && /* @__PURE__ */ (0, import_jsx_runtime.jsxs)("div", { className: "timeline-empty", children: [
      /* @__PURE__ */ (0, import_jsx_runtime.jsx)("p", { className: "timeline-muted", role: "status", children: t("emptyReports") }),
      latest === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime.jsx)(import_client.Button, { onClick: jumpToLatest, children: t("jumpToLastReport") })
    ] })
  ] });
}

// packages/dsh-taskline-ui/src/client/timeline/TaskTree.tsx
var import_react5 = require("react");
var import_client5 = require("@deepseek-ai/dsh-client-ui-primitives/client");

// packages/dsh-taskline-ui/src/client/timeline/core/records.ts
var import_zod2 = require("zod");
var randomUUID = () => crypto.randomUUID();
var id = import_zod2.z.string().trim().min(1).max(80);
var taskId = id.brand();
var treeId = id.brand();
var reportId = id.brand();
var statuses = ["pending", "active", "paused", "blocked", "done", "retired"];
var priorities = ["P0", "P1", "P2", "P3"];
var prioritySchema = import_zod2.z.enum(priorities).nullable();
var controlTargetSchema = import_zod2.z.discriminatedUnion("kind", [
  import_zod2.z.object({ kind: import_zod2.z.literal("tree"), tree: treeId }).strict(),
  import_zod2.z.object({ kind: import_zod2.z.literal("task"), tree: treeId, task: taskId }).strict()
]);
var annotationTargetSchema = import_zod2.z.discriminatedUnion("kind", [
  ...controlTargetSchema.options,
  import_zod2.z.object({ kind: import_zod2.z.literal("report"), report: reportId }).strict()
]);
var annotationId = import_zod2.z.union([import_zod2.z.uuid(), import_zod2.z.string().regex(/^note-[0-9a-f]{16}$/)]);
var annotationText = import_zod2.z.string().trim().min(1).max(4e3);
var timestampSchema = import_zod2.z.number().nonnegative().max(864e13);
var controlActionSchema = import_zod2.z.enum(["pause", "resume"]);
var controlDeliverySchema = import_zod2.z.enum(["sending", "accepted", "unknown"]);
var controlSchema = import_zod2.z.object({
  action: controlActionSchema,
  delivery: controlDeliverySchema,
  outcome: import_zod2.z.object({
    status: import_zod2.z.enum(["applied", "completed", "unavailable", "answered", "superseded"]),
    at: import_zod2.z.number().nonnegative()
  }).strict().nullable()
}).strict();
var annotationSchema = import_zod2.z.object({
  id: annotationId,
  target: annotationTargetSchema,
  text: annotationText,
  createdAt: timestampSchema,
  reply: import_zod2.z.object({ text: annotationText, createdAt: timestampSchema }).strict().nullable(),
  control: controlSchema.optional()
}).strict().refine((annotation) => annotation.control === void 0 || annotation.target.kind !== "report", {
  message: "Control requests address a task or tree"
});
var taskStateSchema = import_zod2.z.object({
  id: taskId,
  parent: taskId.nullable(),
  title: import_zod2.z.string().trim().min(1).max(120),
  description: import_zod2.z.string().max(320),
  status: import_zod2.z.enum(statuses),
  done: import_zod2.z.tuple([import_zod2.z.number().nonnegative(), import_zod2.z.number().positive()]),
  timeShare: import_zod2.z.number().positive(),
  remaining: import_zod2.z.number().nonnegative().nullable(),
  mode: import_zod2.z.enum(["serial", "parallel"]),
  note: import_zod2.z.string().max(400),
  details: import_zod2.z.string().max(4e3),
  priority: prioritySchema.default(null),
  createdAt: import_zod2.z.number(),
  updatedAt: import_zod2.z.number()
}).strict();
var taskRevisionSchema = taskStateSchema.omit({ id: true, createdAt: true, updatedAt: true, timeShare: true, remaining: true, mode: true }).extend({
  at: timestampSchema,
  progress: import_zod2.z.number().min(0).max(1),
  previousProgress: import_zod2.z.number().min(0).max(1).nullable(),
  weight: import_zod2.z.number().positive()
});
var taskSchema = taskStateSchema.extend({ history: taskRevisionSchema.array().default([]) });
var patchSchema = taskSchema.omit({ createdAt: true, updatedAt: true, priority: true, history: true }).partial().extend({
  id: taskId,
  subtree: import_zod2.z.boolean().optional()
}).strict();
var treeSchema = import_zod2.z.object({
  id: treeId,
  title: import_zod2.z.string().trim().min(1).max(120),
  description: import_zod2.z.string().max(320),
  tasks: import_zod2.z.array(taskSchema),
  createdAt: import_zod2.z.number(),
  lastTaskUpdate: timestampSchema.optional()
}).strict();
var taskReceiptSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  tree: treeId,
  title: import_zod2.z.string().min(1).max(120),
  branch: import_zod2.z.string().max(120).nullable(),
  at: timestampSchema,
  previousAt: timestampSchema.nullable(),
  before: import_zod2.z.number().min(0).max(1),
  after: import_zod2.z.number().min(0).max(1),
  total: import_zod2.z.number().int().positive().max(1e3),
  tasks: import_zod2.z.array(
    import_zod2.z.object({
      id: taskId,
      title: import_zod2.z.string().min(1).max(120),
      note: import_zod2.z.string().max(400),
      status: import_zod2.z.enum(statuses),
      before: import_zod2.z.number().min(0).max(1),
      after: import_zod2.z.number().min(0).max(1)
    }).strict()
  ).min(1).max(6)
}).strict().refine((receipt) => receipt.total >= receipt.tasks.length);
var summarySchema = import_zod2.z.object({
  progress: import_zod2.z.array(import_zod2.z.string().trim().min(1).max(600)).min(1).max(4),
  uncertainties: import_zod2.z.array(import_zod2.z.string().trim().min(1).max(600)).max(5),
  userActions: import_zod2.z.array(import_zod2.z.string().trim().min(1).max(600)).max(5)
}).strict();
var timeRangeSchema = import_zod2.z.tuple([import_zod2.z.number(), import_zod2.z.number()]).refine(([start, end]) => end > start);
var activitySchema = import_zod2.z.object({
  start: import_zod2.z.number(),
  olderWorkMs: import_zod2.z.number().nonnegative(),
  ranges: import_zod2.z.array(timeRangeSchema),
  open: import_zod2.z.number().nullable()
});
var reportSchema = import_zod2.z.object({
  id: reportId,
  level: import_zod2.z.number().int().min(0).max(4),
  start: timestampSchema,
  end: timestampSchema,
  // Coverage can precede generation; older reports use end for their elapsed threshold.
  createdAt: timestampSchema.optional(),
  policy: import_zod2.z.string(),
  children: import_zod2.z.array(reportId),
  source: import_zod2.z.enum(["model", "no-activity"]),
  toolCount: import_zod2.z.number().int().nonnegative(),
  covered: import_zod2.z.number().int().nonnegative(),
  contextSeq: import_zod2.z.number().int().nonnegative(),
  workMs: import_zod2.z.number().nonnegative().optional(),
  ranges: import_zod2.z.array(timeRangeSchema).optional(),
  summary: summarySchema
}).strict().refine(
  (report) => report.ranges?.every(([start, end]) => start >= report.start && end <= report.end) ?? true,
  {
    message: "Work ranges must stay inside report coverage"
  }
);
var viewSchema = import_zod2.z.object({
  trees: import_zod2.z.array(treeSchema),
  annotations: import_zod2.z.array(annotationSchema).default([]),
  activeTreeId: treeId.nullable(),
  reports: import_zod2.z.array(reportSchema),
  error: import_zod2.z.string().nullable()
});
var importContinuationSchema = import_zod2.z.object({ id: import_zod2.z.uuid(), text: import_zod2.z.string().min(1) });
var treeRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  callId: import_zod2.z.string(),
  tree: treeSchema,
  receipt: taskReceiptSchema.nullable().optional()
});
var importRecordSchema = treeRecordSchema.extend({
  annotations: annotationSchema.array(),
  prepared: import_zod2.z.literal(true).optional(),
  continuation: importContinuationSchema.optional()
});
var importReadySchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  callId: import_zod2.z.string()
});
var removalRecordSchema = import_zod2.z.object({ version: import_zod2.z.literal(1), sessionId: import_zod2.z.string(), treeId });
var selectionRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  callId: import_zod2.z.string(),
  treeId
});
var annotationRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  annotation: annotationSchema
});
var replyRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  id: annotationId,
  text: annotationText,
  createdAt: import_zod2.z.number().nonnegative()
});
var deliveryRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  id: annotationId,
  delivery: controlDeliverySchema.exclude(["sending"])
});
var priorityRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  treeId,
  taskId,
  priority: prioritySchema,
  createdAt: import_zod2.z.number().nonnegative()
});
var reportRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  report: reportSchema
});
var failureRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  id: reportId,
  message: import_zod2.z.string()
});
var requestRecordSchema = import_zod2.z.object({
  version: import_zod2.z.literal(1),
  sessionId: import_zod2.z.string(),
  id: reportId,
  contextSeq: import_zod2.z.number().int().nonnegative(),
  prefixLength: import_zod2.z.number().int().nonnegative(),
  request: import_zod2.z.json()
});
function newId(kind, hex = randomUUID().replaceAll("-", "")) {
  return `${kind}-${hex.slice(0, 16)}`;
}

// packages/dsh-taskline-ui/src/client/timeline/core/tasks.ts
var progressStates = ["done", "active", "pending", "blocked"];
function emptyParts() {
  return {
    done: { fraction: 0, leaves: 0, titles: [] },
    active: { fraction: 0, leaves: 0, titles: [] },
    pending: { fraction: 0, leaves: 0, titles: [] },
    blocked: { fraction: 0, leaves: 0, titles: [] }
  };
}
function remainderState(status) {
  return status === "active" || status === "blocked" ? status : "pending";
}
function patchTasks(previous, input, at, limit, source = "edit") {
  const patches = patchSchema.array().min(1).max(limit).parse(input);
  const tasks = new Map(previous.map((task2) => [task2.id, task2]));
  const seen = /* @__PURE__ */ new Set();
  for (const patch of patches) {
    if (patch.subtree === true && patch.status !== "retired")
      throw new Error('subtree:true requires status:"retired" and a note to retire the branch');
    if (seen.has(patch.id)) throw new Error(`Duplicate task ${patch.id}`);
    seen.add(patch.id);
    const before = tasks.get(patch.id);
    const done = patch.done ?? before?.done ?? [0, 1];
    if (done[0] > done[1]) throw new Error("Completed units cannot exceed total units");
    const status = patch.status ?? (patch.done === void 0 ? before?.status ?? "pending" : done[0] === done[1] ? "done" : done[0] > 0 ? "active" : "pending");
    if (before !== void 0 && (patch.status !== void 0 || patch.done !== void 0 || patch.parent !== void 0 || patch.timeShare !== void 0 || patch.remaining !== void 0) && !patch.note?.trim())
      throw new Error(`Task ${patch.id} needs a note explaining its change`);
    if (source === "edit" && ["blocked", "paused", "retired"].includes(status) && !patch.note?.trim() && before?.status !== status)
      throw new Error(`Task ${patch.id} needs a reason`);
    if (before?.status === "retired" && patch.status === void 0)
      throw new Error("Restoring a task needs an explicit status");
    const task2 = taskSchema.parse({
      id: patch.id,
      parent: patch.parent === void 0 ? before?.parent ?? null : patch.parent,
      title: patch.title ?? before?.title,
      description: patch.description ?? before?.description ?? "",
      status,
      done: status === "done" ? [done[1], done[1]] : done,
      timeShare: patch.timeShare ?? before?.timeShare ?? 1,
      remaining: status === "done" ? 0 : patch.remaining === void 0 ? before?.remaining ?? null : patch.remaining,
      mode: patch.mode ?? before?.mode ?? "serial",
      note: patch.note ?? before?.note ?? "",
      details: patch.details ?? before?.details ?? "",
      priority: before?.priority ?? null,
      history: before?.history ?? [],
      createdAt: before?.createdAt ?? at,
      updatedAt: at
    });
    if (status === "pending" && task2.done[0] !== 0)
      throw new Error("Pending tasks cannot have completed units");
    if (status === "done" && patch.remaining !== void 0 && patch.remaining !== 0)
      throw new Error("Done tasks have no remaining work");
    tasks.set(task2.id, task2);
  }
  if (tasks.size > limit) throw new Error(`At most ${limit} tasks per tree`);
  const parentOf = (id2) => {
    const ancestor = tasks.get(id2);
    if (ancestor === void 0) throw new Error(`Unknown parent ${id2}`);
    return ancestor.parent;
  };
  for (const task2 of tasks.values()) {
    const ancestors = /* @__PURE__ */ new Set([task2.id]);
    let parent = task2.parent;
    while (parent !== null) {
      if (ancestors.has(parent)) throw new Error("Task tree contains a cycle");
      ancestors.add(parent);
      parent = parentOf(parent);
    }
  }
  for (const patch of patches) {
    if (patch.status !== "retired" || !patch.subtree) continue;
    for (const task2 of tasks.values()) {
      let parent = task2.parent;
      while (parent !== null) {
        if (parent === patch.id) {
          tasks.set(task2.id, { ...task2, status: "retired", updatedAt: at });
          break;
        }
        parent = parentOf(parent);
      }
    }
  }
  for (const task2 of tasks.values()) {
    if (task2.status === "retired") continue;
    if (task2.parent !== null && tasks.get(task2.parent)?.status === "retired")
      throw new Error("Retire the subtree or move its children");
    const children = [...tasks.values()].filter(
      (child) => child.parent === task2.id && child.status !== "retired"
    );
    if (children.length === 0) continue;
    const patch = patches.find((item) => item.id === task2.id);
    if (patch?.done !== void 0 || patch?.remaining !== void 0 || patch?.status !== void 0) {
      throw new Error(
        `Group ${task2.id} derives progress and status from children. Keep the group; retry with state changes only on its leaves.`
      );
    }
    tasks.set(task2.id, { ...task2, done: [0, 1], remaining: null });
  }
  const result = [...tasks.values()];
  const measures = measureAll(result);
  return result.map((task2) => {
    const measure = measures.get(task2.id);
    return measure === void 0 || measure.status === task2.status ? task2 : { ...task2, status: measure.status };
  });
}
function recordTaskHistory(previous, tasks, at) {
  const before = new Map(previous.map((task2) => [task2.id, task2]));
  const oldMeasures = measureAll(previous);
  const measures = measureAll(tasks);
  const snapshot = (task2, measure) => ({
    parent: task2.parent,
    title: task2.title,
    description: task2.description,
    status: task2.status === "retired" ? "retired" : measure?.status ?? task2.status,
    progress: measure?.progress ?? task2.done[0] / task2.done[1],
    done: [...task2.done],
    weight: task2.timeShare,
    note: task2.note,
    details: "",
    priority: task2.priority
  });
  return tasks.map((task2) => {
    const old = before.get(task2.id);
    const current = snapshot(task2, measures.get(task2.id));
    const prior = old === void 0 ? void 0 : snapshot(old, oldMeasures.get(old.id));
    const history = old?.history ?? task2.history;
    const detailsChanged = task2.details !== (old?.details ?? "");
    return {
      ...task2,
      history: !detailsChanged && JSON.stringify(current) === JSON.stringify(prior) ? history : [...history, {
        ...current,
        // The full details stay in the task record. Revisions carry only a changed preview.
        details: detailsChanged ? task2.details.slice(0, 400) : "",
        at,
        previousProgress: prior?.progress ?? null
      }]
    };
  });
}
function prioritiesOf(tasks) {
  const byId = new Map(tasks.map((task2) => [task2.id, task2]));
  const result = /* @__PURE__ */ new Map();
  const visit = (task2) => {
    if (result.has(task2.id)) return result.get(task2.id) ?? null;
    const parent = task2.parent === null ? void 0 : byId.get(task2.parent);
    const priority = task2.priority ?? (parent === void 0 ? null : visit(parent));
    result.set(task2.id, priority);
    return priority;
  };
  for (const task2 of tasks) visit(task2);
  return result;
}
function measureAll(tasks, withParts = false) {
  const children = /* @__PURE__ */ new Map();
  for (const task2 of tasks) {
    if (task2.status === "retired") continue;
    const siblings = children.get(task2.parent);
    if (siblings === void 0) children.set(task2.parent, [task2]);
    else siblings.push(task2);
  }
  const result = /* @__PURE__ */ new Map();
  const visit = (id2, mode) => {
    const rows = children.get(id2);
    if (rows === void 0) return void 0;
    const values = rows.map((task2) => {
      const value2 = visit(task2.id, task2.mode) ?? {
        progress: task2.status === "done" ? 1 : task2.done[0] / task2.done[1],
        remaining: task2.status === "done" ? 0 : task2.remaining,
        status: task2.status
      };
      if (withParts && value2.parts === void 0) {
        value2.parts = emptyParts();
        value2.parts.done.fraction = value2.progress;
        value2.parts[remainderState(value2.status)].fraction = 1 - value2.progress;
        const part = value2.parts[value2.status === "done" ? "done" : remainderState(value2.status)];
        part.leaves = 1;
        part.titles = [task2.title];
      }
      result.set(task2.id, value2);
      return { task: task2, value: value2 };
    });
    const largest = Math.max(...rows.map((task2) => task2.timeShare));
    const total = values.reduce((sum, { task: task2 }) => sum + task2.timeShare / largest, 0);
    const states = values.map(({ value: value2 }) => value2.status);
    const status = states.every((state) => state === "done") ? "done" : states.includes("active") ? "active" : states.includes("blocked") ? "blocked" : states.includes("paused") ? "paused" : "pending";
    const durations = values.map(({ value: value2 }) => value2.remaining ?? 0);
    const value = {
      progress: status === "done" ? 1 : Math.min(
        0.9999,
        values.reduce(
          (sum, { task: task2, value: item }) => sum + task2.timeShare / largest * item.progress,
          0
        ) / total
      ),
      remaining: values.some(({ value: item }) => item.remaining === null) ? null : mode === "parallel" ? Math.max(...durations) : durations.reduce((sum, duration) => sum + duration, 0),
      status
    };
    if (withParts) {
      const parts = emptyParts();
      for (const { task: task2, value: item } of values) {
        const childParts = item.parts;
        for (const state of progressStates) {
          const part = childParts[state];
          parts[state].fraction += task2.timeShare / largest / total * part.fraction;
          parts[state].leaves += part.leaves;
          parts[state].titles.push(...part.titles.slice(0, 6 - parts[state].titles.length));
        }
      }
      parts.done.fraction = value.progress;
      const rest = parts.active.fraction + parts.pending.fraction + parts.blocked.fraction;
      for (const state of ["active", "pending", "blocked"])
        parts[state].fraction = rest === 0 ? 0 : parts[state].fraction / rest * (1 - value.progress);
      if (rest === 0) parts[remainderState(status)].fraction = 1 - value.progress;
      value.parts = parts;
    }
    result.set(id2, value);
    return value;
  };
  visit(null, "serial");
  return result;
}

// packages/dsh-taskline-ui/src/client/timeline/Progress.tsx
var import_react2 = require("react");
var import_client2 = require("@deepseek-ai/dsh-client-ui-primitives/client");
var import_jsx_runtime2 = require("react/jsx-runtime");
var partLabels = {
  done: "completedWork",
  active: "activeWork",
  pending: "pendingWork",
  blocked: "blockedWork"
};
function formatProgress(value, decimals = 2) {
  const percent = Math.max(0, Math.min(1, value)) * 100;
  return Math.min(percent, value < 1 ? 100 - 10 ** -decimals : 100).toFixed(decimals);
}
function formatWeight(weight) {
  return String(Number(weight.toFixed(2)));
}
function Progress({
  value,
  status,
  label,
  decimals = 2,
  parts,
  t
}) {
  const [hovered, setHovered] = (0, import_react2.useState)(null);
  const [dismissed, setDismissed] = (0, import_react2.useState)(false);
  const select = (part2) => {
    setHovered(part2 === void 0 ? null : { part: part2, expanded: false });
  };
  const clear = () => {
    setHovered(null);
    setDismissed(false);
  };
  const segmented = parts !== void 0;
  (0, import_react2.useEffect)(() => {
    if (!segmented && (hovered !== null || dismissed)) {
      setHovered(null);
      setDismissed(false);
      return;
    }
    if (hovered === null || hovered.expanded || !segmented || dismissed) return;
    const timer = setTimeout(() => {
      setHovered((current) => current === hovered ? { ...current, expanded: true } : current);
    }, 500);
    return () => {
      clearTimeout(timer);
    };
  }, [hovered, segmented, dismissed]);
  const describe = (state) => {
    const part2 = parts?.[state];
    if (part2 === void 0) return "";
    const percent = state === "done" ? formatProgress(part2.fraction, decimals) : (part2.fraction * 100).toFixed(decimals);
    return t(partLabels[state], { count: part2.leaves, percent });
  };
  const breakdown = progressStates.map(describe).join("\n");
  const part = hovered === null ? void 0 : parts?.[hovered.part];
  const titles = part?.titles.slice(0, part.leaves > 6 ? 5 : 6).map((title) => `- ${title.replace(/\s+/gu, " ").trim()}`) ?? [];
  if (part !== void 0 && part.leaves > 6) titles.push("- ...");
  const tooltip = hovered === null ? breakdown : [describe(hovered.part), ...hovered.expanded ? titles : []].join("\n");
  const work = (parts?.done.fraction ?? 0) + (parts?.active.fraction ?? 0);
  const tip = (parts?.active.fraction ?? 0) > 0 ? "active" : "done";
  const bar = /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
    "div",
    {
      className: "timeline-progress",
      "data-status": status,
      "data-segmented": parts === void 0 ? void 0 : true,
      role: "progressbar",
      "aria-label": label,
      "aria-valuemin": 0,
      "aria-valuemax": 100,
      "aria-valuenow": Number(formatProgress(value, decimals)),
      "aria-valuetext": parts === void 0 ? `${formatProgress(value, decimals)}%` : breakdown,
      tabIndex: parts === void 0 ? void 0 : 0,
      "aria-keyshortcuts": parts === void 0 ? void 0 : "ArrowLeft ArrowRight",
      onMouseLeave: clear,
      onBlur: clear,
      onFocus: () => {
        const part2 = progressStates.find((state) => (parts?.[state].fraction ?? 0) > 0);
        select(part2);
      },
      onKeyDown: (event) => {
        if (segmented && event.key === "Escape") {
          event.preventDefault();
          event.stopPropagation();
          setHovered(null);
          setDismissed(true);
        }
        if (event.key !== "ArrowLeft" && event.key !== "ArrowRight") return;
        const visible = progressStates.filter((state) => (parts?.[state].fraction ?? 0) > 0);
        if (visible.length === 0) return;
        event.preventDefault();
        const current = hovered === null ? -1 : visible.indexOf(hovered.part);
        const direction = event.key === "ArrowRight" ? 1 : -1;
        const index = current < 0 ? direction === 1 ? 0 : visible.length - 1 : (current + direction + visible.length) % visible.length;
        select(visible[index]);
      },
      children: parts === void 0 ? /* @__PURE__ */ (0, import_jsx_runtime2.jsx)("span", { style: { width: `${Math.max(0, Math.min(1, value)) * 100}%` } }) : /* @__PURE__ */ (0, import_jsx_runtime2.jsxs)(import_jsx_runtime2.Fragment, { children: [
        progressStates.map((state) => /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "span",
          {
            "data-part": state,
            "data-tip": state === tip ? true : void 0,
            "aria-hidden": "true",
            style: { width: `${parts[state].fraction * 100}%` },
            onMouseEnter: () => {
              select(state);
            }
          },
          state
        )),
        /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(
          "span",
          {
            className: "timeline-progress-highlight",
            "data-flow": status === "active" && work > 0 ? true : void 0,
            "aria-hidden": "true",
            style: { width: `${work * 100}%` }
          }
        )
      ] })
    }
  );
  return parts === void 0 ? bar : /* @__PURE__ */ (0, import_jsx_runtime2.jsx)(import_client2.Tooltip, { label: tooltip, disabled: dismissed, side: "top", portal: true, maxWidth: 360, children: bar });
}

// packages/dsh-taskline-ui/src/client/timeline/status.ts
var statusTones = {
  pending: "neutral",
  active: "info",
  paused: "neutral",
  blocked: "warning",
  done: "success",
  retired: "quiet"
};

// packages/dsh-taskline-ui/src/client/timeline/TaskActions.tsx
var import_react3 = require("react");
var import_client3 = require("@deepseek-ai/dsh-client-ui-primitives/client");

// packages/dsh-taskline-ui/src/client/timeline/core/controls.ts
var CONTROL_WAIT_MS = 2 * 6e4;
function sameControlTarget(left, right) {
  return left.kind === right.kind && left.kind !== "report" && right.kind !== "report" && left.tree === right.tree && (left.kind !== "task" || right.kind === "task" && left.task === right.task);
}
function latestControl(annotations, target) {
  return annotations.findLast((item) => item.control !== void 0 && sameControlTarget(item.target, target));
}
function controlTargetsOverlap(left, right, trees) {
  if (left.kind === "report" || right.kind === "report" || left.tree !== right.tree) return false;
  if (left.kind === "tree" || right.kind === "tree") return true;
  const tree = trees.find((tree2) => tree2.id === left.tree);
  const contains = (parent, child) => {
    const seen = /* @__PURE__ */ new Set();
    let id2 = child;
    while (id2 !== null && !seen.has(id2)) {
      if (id2 === parent) return true;
      seen.add(id2);
      id2 = tree?.tasks.find((task2) => task2.id === id2)?.parent ?? null;
    }
    return false;
  };
  return contains(left.task, right.task) || contains(right.task, left.task);
}
function pendingControl(annotations, target, trees, now) {
  return annotations.findLast(
    (item) => item.control?.outcome === null && now - item.createdAt < CONTROL_WAIT_MS && controlTargetsOverlap(item.target, target, trees)
  );
}

// packages/dsh-taskline-ui/src/client/timeline/TaskActions.tsx
var import_jsx_runtime3 = require("react/jsx-runtime");
function TaskActions({
  tree,
  task: task2,
  status,
  playback,
  request,
  setPriority,
  annotate,
  annotationOpen = false,
  t,
  children
}) {
  const sending = (0, import_react3.useRef)(false);
  const [message, setMessage] = (0, import_react3.useState)(null);
  const [busy, setBusy] = (0, import_react3.useState)(false);
  const [menu, setMenu] = (0, import_react3.useState)(false);
  const updatedAt = task2?.updatedAt ?? Math.max(tree.createdAt, ...tree.tasks.map((task3) => task3.updatedAt));
  (0, import_react3.useEffect)(() => {
    setMessage(null);
  }, [status, updatedAt]);
  const wholePlan = task2 === void 0;
  const parentPriority = task2?.parent == null ? null : prioritiesOf(tree.tasks).get(task2.parent) ?? null;
  const priority = task2?.priority ?? parentPriority;
  const target = task2 === void 0 ? { kind: "tree", tree: tree.id } : { kind: "task", tree: tree.id, task: task2.id };
  const receipt = pendingControl(playback.annotations, target, playback.trees, playback.now) ?? latestControl(playback.annotations, target);
  const control = receipt?.control;
  const unconfirmed = control?.outcome === null;
  const waiting = receipt !== void 0 && unconfirmed && playback.now - receipt.createdAt < CONTROL_WAIT_MS;
  const retry = unconfirmed || control?.outcome?.status === "answered";
  const available = status !== "done" && status !== "retired" && tree.tasks.some((task3) => task3.status !== "retired");
  const perform = (0, import_react3.useCallback)(async (operation, priority2 = false) => {
    if (sending.current) return;
    sending.current = true;
    setBusy(true);
    setMessage(null);
    try {
      await operation();
    } catch {
      setMessage(priority2 ? "prioritySaveFailed" : "taskRequestFailed");
    } finally {
      sending.current = false;
      setBusy(false);
    }
  }, []);
  const action = retry ? control.action : status === "active" ? "pause" : "resume";
  const requesting = status !== "done" && !waiting && !retry;
  const text = status === "done" ? t("taskCompleted") : waiting ? t(action === "pause" ? "pausePending" : "resumePending") : retry ? t(action === "pause" ? "retryPause" : "retryResume") : t(action === "pause" ? "pauseTask" : "resumeTask");
  const label = wholePlan && requesting ? t(action === "pause" ? "pausePlan" : "resumePlan") : text;
  const runTask = (0, import_react3.useCallback)(() => {
    void perform(() => request({ action, tree, ...task2 === void 0 ? {} : { task: task2 } }));
  }, [action, perform, request, task2, tree]);
  const closeMenu = (0, import_react3.useCallback)(() => {
    setMenu(false);
  }, []);
  const toggleMenu = (0, import_react3.useCallback)(() => {
    setMenu(!menu);
  }, [menu]);
  const selectPriority = (0, import_react3.useCallback)((id2) => {
    setMenu(false);
    const chosen = priorities.find((item) => item === id2) ?? null;
    if (task2 === void 0) return;
    if (chosen !== task2.priority && setPriority !== void 0) void perform(() => setPriority(chosen), true);
  }, [perform, setPriority, task2]);
  const playbackButton = /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
    import_client3.Button,
    {
      className: wholePlan ? "timeline-playback" : "timeline-task-action",
      "data-action": status === "done" ? "done" : action,
      "data-pending": waiting,
      "data-retry": retry || void 0,
      "aria-label": label,
      disabled: busy || !available || waiting,
      onClick: runTask,
      children: [
        wholePlan && waiting ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "timeline-playback-pending", "aria-hidden": "true", children: "\u2026" }) : status === "done" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_client3.IconCheckOutlineRegular, { size: 18 }) : action === "pause" ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_client3.IconPauseOutlineRegular, { size: 18 }) : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_client3.IconPlayOutlineRegular, { size: 18 }),
        wholePlan ? retry && !waiting ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "timeline-playback-retry", "aria-hidden": "true" }) : null : /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: text })
      ]
    }
  );
  const playbackControl = /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
    import_client3.Tooltip,
    {
      label: busy ? t("sendingTaskRequest") : waiting ? `${label} \xB7 ${t(control.delivery === "unknown" ? "controlDeliveryUnknown" : "controlWaitingHint")}` : retry ? `${label} \xB7 ${t("controlUnconfirmedHint")}` : `${label} \xB7 ${t("taskControlsHint")}`,
      side: "top",
      portal: true,
      children: /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
        "span",
        {
          className: "timeline-playback-anchor",
          tabIndex: waiting ? 0 : void 0,
          role: waiting ? "group" : void 0,
          "aria-label": waiting ? label : void 0,
          children: playbackButton
        }
      )
    }
  );
  return /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("div", { className: wholePlan ? "timeline-plan-controls" : "timeline-task-controls", children: [
    wholePlan && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "div",
      {
        className: "timeline-overall",
        role: available ? "group" : void 0,
        "aria-label": available ? t("taskControls") : void 0,
        "aria-busy": busy || waiting,
        children: [
          available ? playbackControl : null,
          children
        ]
      }
    ),
    !wholePlan && /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
      "div",
      {
        className: "timeline-task-grid",
        role: "group",
        "aria-label": t("taskControls"),
        "aria-busy": busy || waiting,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(
            import_client3.Menu,
            {
              open: menu,
              onClose: closeMenu,
              side: "top",
              portal: true,
              compact: true,
              autoFocus: true,
              className: "timeline-priority-menu",
              selectedId: task2.priority ?? "none",
              anchor: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
                import_client3.Button,
                {
                  className: "timeline-task-action timeline-priority-trigger",
                  "aria-label": `${t("priority")}: ${priority ?? t("noPriority")}`,
                  title: t("priorityHint"),
                  "aria-haspopup": "menu",
                  "aria-expanded": menu,
                  disabled: busy || status === "retired",
                  onClick: toggleMenu,
                  children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_client3.IconQueueOutlineRegular, { size: 16 }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "timeline-priority-title", children: [
                      t("priority"),
                      ":"
                    ] }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "timeline-priority-badge", "data-priority": priority ?? "none", children: priority ?? t("noPriority") }),
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_client3.IconChevronsUpDownOutlineRegular, { size: 12 })
                  ]
                }
              ),
              items: [
                ...priorities.map((value) => ({
                  id: value,
                  label: /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)("span", { className: "timeline-priority-option", children: [
                    /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { className: "timeline-priority-badge", "data-priority": value, children: value }),
                    t(`priority${value}`)
                  ] })
                })),
                {
                  id: "none",
                  label: parentPriority === null ? t("noPriority") : `${t("inheritedPriority")}: ${parentPriority}`
                }
              ],
              onSelect: selectPriority
            }
          ),
          playbackControl,
          /* @__PURE__ */ (0, import_jsx_runtime3.jsxs)(
            import_client3.Button,
            {
              className: "timeline-task-action",
              "aria-label": t("addAnnotation"),
              "aria-pressed": annotationOpen,
              "aria-expanded": annotationOpen,
              disabled: busy || status === "retired",
              onClick: annotate,
              children: [
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)(import_client3.IconListPenOutlineRegular, { size: 18 }),
                /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("span", { children: t("addAnnotation") })
              ]
            }
          )
        ]
      }
    ),
    message !== null ? /* @__PURE__ */ (0, import_jsx_runtime3.jsx)("small", { className: "timeline-error", role: "alert", children: t(message) }) : null
  ] });
}

// packages/dsh-taskline-ui/src/client/timeline/TreeTransfer.tsx
var import_react4 = require("react");
var import_client4 = require("@deepseek-ai/dsh-client-ui-primitives/client");

// packages/dsh-taskline-ui/src/client/timeline/core/checkpoint.ts
var import_zod3 = require("zod");
var CHECKPOINT_BYTES = 2 * 1024 * 1024;
var task = import_zod3.z.object({
  id: taskId,
  parent: taskId.nullable().optional(),
  title: import_zod3.z.string().trim().min(1).max(120),
  description: import_zod3.z.string().max(320).optional(),
  status: import_zod3.z.enum(statuses).optional(),
  done: import_zod3.z.tuple([import_zod3.z.number().nonnegative(), import_zod3.z.number().positive()]).optional(),
  weight: import_zod3.z.number().positive().optional(),
  note: import_zod3.z.string().max(400).optional(),
  details: import_zod3.z.string().max(4e3).optional(),
  priority: prioritySchema.optional(),
  history: taskRevisionSchema.array().optional()
}).strict();
var discussion = import_zod3.z.object({
  task: taskId.optional(),
  text: annotationText,
  createdAt: timestampSchema.optional(),
  reply: import_zod3.z.object({ text: annotationText, createdAt: timestampSchema.optional() }).strict().optional()
}).strict();
var schema = import_zod3.z.object({
  format: import_zod3.z.literal("dsh-timeline-tree"),
  version: import_zod3.z.literal(1),
  title: import_zod3.z.string().trim().min(1).max(120),
  description: import_zod3.z.string().max(320).optional(),
  elapsedMs: import_zod3.z.number().nonnegative().max(Number.MAX_SAFE_INTEGER).optional(),
  tasks: task.array().max(1e3),
  discussions: discussion.array().max(1e4).optional(),
  metadata: import_zod3.z.record(import_zod3.z.string(), import_zod3.z.json()).optional()
}).strict();
var Checkpoint = class _Checkpoint {
  constructor(data, tasks) {
    this.data = data;
    this.tasks = tasks;
  }
  data;
  tasks;
  /**
   * Validate a UTF-8-sized JSON file and its complete task graph before any write.
   * @param text - the text to parse.
   * @returns the validated portable plan.
   */
  static fromString(text) {
    if (new TextEncoder().encode(text).byteLength > CHECKPOINT_BYTES)
      throw new Error("Timeline checkpoint exceeds 2 MiB");
    return _Checkpoint.fromJson(JSON.parse(text));
  }
  /**
   * Normalize file values through the same graph and progress checks as task edits.
   * @param input - input to validate.
   * @returns the validated portable plan.
   */
  static fromJson(input) {
    const result = schema.safeParse(input);
    if (!result.success) {
      const detail = result.error.issues.slice(0, 1).map(
        ({ path, message }) => `${path.length ? ` (${path.join(".")})` : ""}: ${message}`
      ).join("");
      throw new Error(`Invalid Timeline checkpoint${detail}`);
    }
    const { tasks: inputTasks, ...data } = result.data;
    const metadata = /* @__PURE__ */ new Map();
    const patches = inputTasks.map(({ weight, priority, history, ...task2 }) => {
      metadata.set(task2.id, { priority: priority ?? null, history: history ?? [] });
      return { ...task2, ...weight === void 0 ? {} : { timeShare: weight } };
    });
    const tasks = inputTasks.length === 0 ? [] : patchTasks([], patches, 0, 1e3, "checkpoint").map((task2) => ({
      ...task2,
      ...metadata.get(task2.id)
    }));
    const ids = new Set(tasks.map((task2) => task2.id));
    if (data.discussions?.some((note) => note.task !== void 0 && !ids.has(note.task)))
      throw new Error("Timeline checkpoint discussion refers to an unknown task");
    return new _Checkpoint(data, tasks);
  }
  /**
   * Export one acknowledged tree and its ordinary user discussions without live requests.
   * @param tree - the task tree before the change.
   * @param annotations - saved notes and work requests.
   * @param now - current wall clock time in milliseconds.
   * @param sessionId - identifier of the owning session.
   * @param pluginVersion - release version to include in the export metadata, when known.
   * @returns the portable snapshot of the tree.
   */
  static fromTree(tree, annotations, now, sessionId, pluginVersion) {
    const done = tree.tasks.every((task2) => task2.status === "done" || task2.status === "retired");
    const end = done ? Math.max(tree.createdAt, ...tree.tasks.map((task2) => task2.updatedAt)) : now;
    return new _Checkpoint(
      {
        format: "dsh-timeline-tree",
        version: 1,
        title: tree.title,
        ...tree.description ? { description: tree.description } : {},
        elapsedMs: Math.max(0, end - tree.createdAt),
        metadata: {
          plugin: "@deepseek-ai/dsh-timeline",
          ...pluginVersion === void 0 ? {} : { pluginVersion },
          exportedAt: new Date(now).toISOString(),
          sourceSessionId: sessionId,
          sourceTreeId: tree.id,
          treeCreatedAt: new Date(tree.createdAt).toISOString(),
          lastTaskUpdatedAt: new Date(
            Math.max(tree.createdAt, ...tree.tasks.map((task2) => task2.updatedAt))
          ).toISOString()
        },
        discussions: annotations.filter(
          (note) => note.control === void 0 && note.target.kind !== "report" && note.target.tree === tree.id
        ).map((note) => ({
          ...note.target.kind === "task" ? { task: note.target.task } : {},
          text: note.text,
          createdAt: note.createdAt,
          ...note.reply === null ? {} : { reply: note.reply }
        }))
      },
      structuredClone(tree.tasks)
    );
  }
  /**
   * Return canonical readable fields; empty text, default values and inert metadata are omitted.
   * @returns portable data without descriptive metadata.
   */
  toJson() {
    const parents = new Set(this.tasks.filter((task2) => task2.status !== "retired").map((task2) => task2.parent));
    return {
      format: "dsh-timeline-tree",
      version: 1,
      title: this.data.title,
      ...this.data.description ? { description: this.data.description } : {},
      ...this.data.elapsedMs ? { elapsedMs: this.data.elapsedMs } : {},
      tasks: this.tasks.map((task2) => ({
        id: task2.id,
        title: task2.title,
        ...task2.parent === null ? {} : { parent: task2.parent },
        ...task2.description ? { description: task2.description } : {},
        ...parents.has(task2.id) || task2.status === "pending" ? {} : { status: task2.status },
        ...parents.has(task2.id) || task2.done[0] === 0 && task2.done[1] === 1 ? {} : { done: task2.done },
        ...task2.timeShare === 1 ? {} : { weight: task2.timeShare },
        ...task2.note ? { note: task2.note } : {},
        ...task2.details ? { details: task2.details } : {},
        ...task2.priority === null ? {} : { priority: task2.priority },
        ...task2.history.length === 0 ? {} : { history: task2.history }
      })),
      ...this.data.discussions?.length ? { discussions: this.data.discussions } : {}
    };
  }
  /**
   * Encode a checkpoint that the same bounded reader can import.
   * @returns the complete JSON export.
   */
  toString() {
    const text = `${JSON.stringify({ ...this.toJson(), ...this.data.metadata ? { metadata: this.data.metadata } : {} }, null, 2)}
`;
    if (new TextEncoder().encode(text).byteLength > CHECKPOINT_BYTES)
      throw new Error("Timeline checkpoint exceeds 2 MiB");
    return text;
  }
  /**
   * Create detached local identities; imported active leaves wait for an explicit continuation.
   * @param id - new identifier for the imported tree.
   * @param now - current wall clock time in milliseconds.
   * @returns the restored tree, notes, and unfinished work.
   */
  restore(id2, now) {
    const saved = structuredClone(this.tasks);
    const parents = new Set(this.tasks.filter((task2) => task2.status !== "retired").map((task2) => task2.parent));
    const active = this.tasks.filter((task2) => !parents.has(task2.id) && task2.status === "active");
    const paused = active.length === 0 ? saved : patchTasks(
      saved,
      active.map(({ id: id3, note }) => ({
        id: id3,
        status: "paused",
        note: note || "Imported checkpoint; awaiting continuation."
      })),
      now,
      1e3
    );
    const tasks = recordTaskHistory(saved, paused, now).map((task2) => ({
      ...task2,
      createdAt: now,
      updatedAt: now
    }));
    const selected = treeId.parse(id2);
    return {
      tree: {
        id: selected,
        title: this.data.title,
        description: this.data.description ?? "",
        tasks,
        createdAt: Math.max(0, now - (this.data.elapsedMs ?? 0))
      },
      annotations: (this.data.discussions ?? []).map((note) => ({
        id: newId("note"),
        target: note.task === void 0 ? { kind: "tree", tree: selected } : { kind: "task", tree: selected, task: note.task },
        text: note.text,
        createdAt: note.createdAt ?? now,
        reply: note.reply === void 0 ? null : { text: note.reply.text, createdAt: note.reply.createdAt ?? now }
      })),
      resume: active.map((task2) => task2.id)
    };
  }
};

// packages/dsh-taskline-ui/src/client/timeline/TreeTransfer.tsx
var import_jsx_runtime4 = require("react/jsx-runtime");
var randomUUID2 = () => crypto.randomUUID();
function exportTree(tree, annotations, sessionId) {
  const text = Checkpoint.fromTree(tree, annotations, Date.now(), sessionId, process.env.DSH_CLIENT_VERSION).toString();
  const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
  try {
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${tree.title.replace(/[<>:"/\\|?*\u0000-\u001f]/g, "-").slice(0, 80)}.timeline.json`;
    anchor.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}
function TreeTransfer({
  mode,
  sessionId,
  tree,
  view,
  running,
  decimals,
  close,
  imported,
  removed,
  importTree,
  removeTree,
  t
}) {
  const input = (0, import_react4.useRef)(null);
  const version = (0, import_react4.useRef)(0);
  const requestId = (0, import_react4.useRef)(randomUUID2());
  const saving = (0, import_react4.useRef)(false);
  const [file, setFile] = (0, import_react4.useState)(null);
  const [proceed, setProceed] = (0, import_react4.useState)(false);
  const [copy, setCopy] = (0, import_react4.useState)(false);
  const [busy, setBusy] = (0, import_react4.useState)(false);
  const [error, setError] = (0, import_react4.useState)(null);
  (0, import_react4.useEffect)(() => () => {
    version.current++;
  }, []);
  const read = async (selected) => {
    const current = ++version.current;
    setBusy(true);
    setFile(null);
    setError(null);
    try {
      if (selected.size > CHECKPOINT_BYTES) throw new Error("Timeline checkpoint exceeds 2 MiB");
      const content = await selected.text();
      if (version.current !== current) return;
      const checkpoint = Checkpoint.fromString(content);
      setFile({ name: selected.name, content, checkpoint });
      requestId.current = randomUUID2();
    } catch (error2) {
      if (version.current === current)
        setError(error2 instanceof Error ? error2.message.slice(0, 1e3) : t("treeTransferFailed"));
    } finally {
      if (version.current === current) setBusy(false);
    }
  };
  const remove = mode === "remove" && tree !== void 0;
  const submit = remove ? async () => {
    const result = await removeTree(tree.id);
    removed(result.removed && !result.notified && !result.draft);
  } : mode === "import" && file !== null ? async () => {
    const result = await importTree({ id: requestId.current, content: file.content, copy, continue: proceed });
    imported(result.tree, proceed && !result.notified);
  } : void 0;
  const perform = (0, import_react4.useCallback)(async (submit2) => {
    if (saving.current) return;
    saving.current = true;
    setBusy(true);
    setError(null);
    try {
      await submit2();
      close();
    } catch (error2) {
      setError(error2 instanceof Error ? error2.message.slice(0, 1e3) : t("treeTransferFailed"));
    } finally {
      saving.current = false;
      setBusy(false);
    }
  }, [close, t]);
  const closeWhenIdle = (0, import_react4.useCallback)(() => {
    if (!busy) close();
  }, [busy, close]);
  const exportCurrentTree = (0, import_react4.useCallback)(() => {
    if (tree === void 0) return;
    try {
      exportTree(tree, view.annotations, sessionId);
    } catch (error2) {
      setError(error2 instanceof Error ? error2.message : t("treeTransferFailed"));
    }
  }, [sessionId, t, tree, view.annotations]);
  const confirmTransfer = (0, import_react4.useCallback)(() => {
    if (submit === void 0) return;
    void perform(submit);
  }, [perform, submit]);
  const chooseCheckpoint = (0, import_react4.useCallback)(() => {
    input.current?.click();
  }, []);
  const progress = file === null ? 0 : measureAll(file.checkpoint.tasks).get(null)?.progress ?? 0;
  let submitLabel = t("importTree");
  if (busy) submitLabel = t("saving");
  else if (mode === "remove") submitLabel = t("deleteTree");
  return /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(
    import_client4.Modal,
    {
      open: mode !== null,
      onClose: closeWhenIdle,
      title: t(mode === "remove" ? "deleteTree" : "importTree"),
      closeLabel: t("cancel"),
      className: "timeline-transfer",
      description: remove ? t("deleteTreeHint", { title: tree.title }) : t("checkpointHint"),
      footer: /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)(import_jsx_runtime4.Fragment, { children: [
        remove ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          import_client4.Button,
          {
            disabled: busy,
            onClick: exportCurrentTree,
            children: t("exportTree")
          }
        ) : null,
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(import_client4.Button, { disabled: busy, onClick: close, children: t("cancel") }),
        /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
          import_client4.Button,
          {
            variant: mode === "remove" ? "outline" : "primary",
            className: mode === "remove" ? "timeline-delete" : void 0,
            disabled: busy || running || submit === void 0,
            onClick: submit === void 0 ? void 0 : confirmTransfer,
            children: submitLabel
          }
        )
      ] }),
      children: [
        mode === "import" && /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { className: "timeline-transfer-options", children: [
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            "input",
            {
              ref: input,
              type: "file",
              accept: ".json,application/json",
              hidden: true,
              "aria-label": t("chooseCheckpoint"),
              onChange: (event) => {
                const selected = event.currentTarget.files?.[0];
                event.currentTarget.value = "";
                if (selected !== void 0) void read(selected);
              }
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
            import_client4.Button,
            {
              variant: "outline",
              disabled: busy,
              "data-modal-autofocus": true,
              onClick: chooseCheckpoint,
              children: t("chooseCheckpoint")
            }
          ),
          file === null ? null : /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("strong", { children: file.checkpoint.toJson().title }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "timeline-muted", children: file.name }),
            /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("p", { children: [
              t("taskCount", { count: file.checkpoint.tasks.length }),
              " \xB7",
              " ",
              formatProgress(progress, decimals),
              "%"
            ] })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "input",
              {
                type: "checkbox",
                disabled: busy,
                checked: proceed,
                onChange: (event) => {
                  setProceed(event.currentTarget.checked);
                  requestId.current = randomUUID2();
                }
              }
            ),
            t("continueCheckpoint")
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime4.jsxs)("label", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime4.jsx)(
              "input",
              {
                type: "checkbox",
                disabled: busy,
                checked: copy,
                onChange: (event) => {
                  setCopy(event.currentTarget.checked);
                  requestId.current = randomUUID2();
                }
              }
            ),
            t("copyCheckpoint")
          ] })
        ] }),
        running ? /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { role: "status", children: t("treeIdleRequired") }) : null,
        error === null ? null : /* @__PURE__ */ (0, import_jsx_runtime4.jsx)("p", { className: "timeline-error", role: "alert", children: error })
      ]
    }
  );
}

// packages/dsh-taskline-ui/src/client/timeline/TaskTree.tsx
var import_jsx_runtime5 = require("react/jsx-runtime");
function formatTokens(tokens) {
  if (!Number.isFinite(tokens) || tokens <= 0) return "0";
  if (tokens >= 1e6) return `${(tokens / 1e6).toFixed(1)}m`;
  if (tokens >= 1e3) return `${(tokens / 1e3).toFixed(1)}k`;
  return String(Math.round(tokens));
}
function formatMinutes(minutes) {
  return minutes < 1 ? "<1m" : minutes < 60 ? `${minutes}m` : formatDuration(minutes * MINUTE_MS);
}
function TaskTree({
  sessionId,
  taskline,
  view,
  state,
  now,
  decimals,
  segmented = true,
  update,
  toggle,
  openTask,
  requestTask,
  playback,
  running,
  importTree,
  removeTree,
  t
}) {
  const menuButton = (0, import_react5.useRef)(null);
  const [menuOpen, setMenuOpen] = (0, import_react5.useState)(false);
  const [transfer, setTransfer] = (0, import_react5.useState)(null);
  const [deleteTarget, setDeleteTarget] = (0, import_react5.useState)();
  const [message, setMessage] = (0, import_react5.useState)(null);
  const tree = view.trees.find((item) => item.id === (state.tree ?? view.activeTreeId));
  const missing = state.tree !== null && tree === void 0;
  const treeIndex = view.trees.findIndex((item) => item.id === tree?.id);
  const single = view.trees.length === 1 && tree !== void 0;
  const previous = view.trees[treeIndex - 1];
  const next = view.trees[treeIndex + 1];
  const select = (0, import_react5.useCallback)((target) => {
    update({ tree: target.id });
    setMenuOpen(false);
  }, [update]);
  const closeMenu = (0, import_react5.useCallback)(() => {
    setMenuOpen(false);
  }, []);
  const toggleMenu = (0, import_react5.useCallback)(() => {
    setMenuOpen(!menuOpen);
  }, [menuOpen]);
  const selectPrevious = (0, import_react5.useCallback)(() => {
    if (previous === void 0) return;
    select(previous);
  }, [previous, select]);
  const selectNext = (0, import_react5.useCallback)(() => {
    if (next === void 0) return;
    select(next);
  }, [next, select]);
  const previousAction = previous === void 0 ? void 0 : selectPrevious;
  const nextAction = next === void 0 ? void 0 : selectNext;
  const foldBadges = (0, import_react5.useMemo)(() => {
    const badges = /* @__PURE__ */ new Map();
    if (!taskline) return badges;
    const timelineIdOf = new Map(taskline.tasks.map((task2) => [task2.id, task2.timelineId]));
    for (const fold of taskline.folds) {
      const key = fold.taskId !== null ? timelineIdOf.get(fold.taskId) : void 0;
      if (key === void 0 || key === null) continue;
      const current = badges.get(key) ?? { count: 0, tokens: 0 };
      badges.set(key, { count: current.count + 1, tokens: current.tokens + (fold.tokens ?? 0) });
    }
    return badges;
  }, [taskline]);
  const measures = (0, import_react5.useMemo)(() => measureAll(tree?.tasks ?? [], segmented), [tree, segmented]);
  const priorities2 = (0, import_react5.useMemo)(() => prioritiesOf(tree?.tasks ?? []), [tree]);
  const parents = (0, import_react5.useMemo)(
    () => new Set(tree?.tasks.filter((task2) => task2.status !== "retired").map((task2) => task2.parent)),
    [tree]
  );
  const overall = measures.get(null);
  const leaves = tree?.tasks.filter((item) => item.status !== "retired" && !parents.has(item.id)) ?? [];
  const done = leaves.filter((item) => item.status === "done").length;
  const working = overall?.status === "active" && running;
  const observedAt = !working && tree !== void 0 ? Math.max(tree.createdAt, ...tree.tasks.map((item) => item.updatedAt)) : now;
  const elapsed = tree === void 0 ? 0 : Math.max(0, observedAt - tree.createdAt);
  const remaining = overall === void 0 || overall.progress <= 0 ? null : elapsed * (1 - overall.progress) / overall.progress;
  const remainingText = remaining === null ? t("unknown") : `\u2248${formatMinutes(Math.max(1, Math.round(remaining / MINUTE_MS)))}`;
  const estimateHint = `${t("estimateCalculated")}: ${remainingText}

${t("estimateHint")}`;
  const collapsed = tree !== void 0 && Object.hasOwn(state.collapsed, tree.id) ? state.collapsed[tree.id] : void 0;
  const selectMenuItem = (0, import_react5.useCallback)((id2) => {
    setMenuOpen(false);
    setMessage(null);
    if (id2 === "import" || id2 === "remove") {
      menuButton.current?.focus({ preventScroll: true });
      if (id2 === "remove") setDeleteTarget(tree);
      setTransfer(id2);
      return;
    }
    const selected = tree;
    if (id2 === "export") {
      try {
        exportTree(selected, view.annotations, sessionId);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : t("treeTransferFailed"));
      }
      return;
    }
    update({
      collapsed: {
        ...state.collapsed,
        [selected.id]: id2 === "expand" ? [] : selected.tasks.filter((task2) => parents.has(task2.id)).map((task2) => task2.id)
      }
    });
    setMenuOpen(false);
  }, [parents, sessionId, state.collapsed, t, tree, update, view.annotations]);
  const closeTransfer = (0, import_react5.useCallback)(() => {
    setTransfer(null);
  }, []);
  const imported = (0, import_react5.useCallback)((id2, warning) => {
    update({ tree: id2, tab: "tasks", details: { ...state.details, tasks: [] } });
    setMessage(warning ? t("treeNotifyUnknown") : null);
  }, [state.details, t, update]);
  const removed = (0, import_react5.useCallback)((warning) => {
    setMessage(warning ? t("treeNotifyUnknown") : null);
  }, [t]);
  const clearTree = (0, import_react5.useCallback)(() => {
    update({ tree: null });
  }, [update]);
  const startImport = (0, import_react5.useCallback)(() => {
    setTransfer("import");
  }, []);
  const rows = (parent) => tree?.tasks.filter((item) => item.parent === parent && item.status !== "retired").map((item) => {
    const measure = measures.get(item.id);
    const nested = parents.has(item.id);
    const expanded = !collapsed?.includes(item.id);
    const status = measure.status;
    const priority = priorities2.get(item.id) ?? null;
    return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("li", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "timeline-task", "data-status": status, children: [
        nested ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          "button",
          {
            className: "timeline-disclosure",
            "aria-label": item.title,
            "aria-expanded": expanded,
            onClick: () => {
              toggle(tree.id, item.id);
            },
            children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "timeline-caret", "data-expanded": expanded, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconChevronRightOutlineRegular, { size: 14 }) })
          }
        ) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "timeline-leaf", "data-status": status, "aria-hidden": "true", children: status === "done" ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconCheckOutlineRegular, { size: 14 }) : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "timeline-status-dot" }) }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          "button",
          {
            className: "timeline-task-title",
            "data-tree-id": tree.id,
            "data-task-id": item.id,
            onClick: () => {
              openTask(tree.id, item.id);
            },
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: item.title }),
              /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("small", { children: [
                /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.Tag, { tone: statusTones[status], children: t(status) }),
                (() => {
                  const badge = foldBadges.get(item.id);
                  return badge !== void 0 && badge.count > 0 ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.Tag, { tone: "quiet", className: "timeline-fold-badge", "data-fold-badge": true, children: `${badge.count} \u25B8 ${formatTokens(badge.tokens)}` }) : null;
                })(),
                priority === null ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "timeline-priority-badge", "data-priority": priority, children: priority }),
                item.note ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { className: "timeline-task-note", children: item.note }) : null
              ] })
            ]
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          Progress,
          {
            label: `${item.title} ${t("progress")}`,
            value: measure.progress,
            status,
            decimals,
            parts: measure.parts,
            t
          }
        ),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "timeline-percent", children: [
          formatProgress(measure.progress, decimals),
          "%"
        ] })
      ] }),
      nested && expanded ? /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { children: rows(item.id) }) : null
    ] }, item.id);
  });
  return /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("section", { className: "timeline-task-tree", "aria-label": t("tasks"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
      "nav",
      {
        className: "timeline-tree-navigation",
        "aria-label": t("taskTreeChoice"),
        "data-single": single || void 0,
        children: [
          view.trees.length !== 0 && !missing && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
            single ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
              import_client5.Button,
              {
                className: "timeline-icon-button",
                "aria-label": t("previousTree"),
                title: t("previousTree"),
                disabled: previous === void 0,
                onClick: previousAction,
                children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconChevronLeftOutlineRegular, { size: 18 })
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "timeline-tree-label", children: [
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "timeline-tree-picker", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                "select",
                {
                  "aria-label": t("taskTreeChoice"),
                  value: tree?.id ?? "",
                  onChange: (event) => {
                    const selected = view.trees.find((item) => item.id === event.currentTarget.value);
                    if (selected !== void 0) select(selected);
                  },
                  children: view.trees.map((item) => /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("option", { value: item.id, children: item.title }, item.id))
                }
              ) }),
              single ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("small", { children: [
                treeIndex + 1,
                " / ",
                view.trees.length
              ] })
            ] }),
            single ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
              import_client5.Button,
              {
                className: "timeline-icon-button",
                "aria-label": t("nextTree"),
                title: t("nextTree"),
                disabled: next === void 0,
                onClick: nextAction,
                children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconChevronRightOutlineRegular, { size: 18 })
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("div", { className: "timeline-tree-actions", children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
            import_client5.Menu,
            {
              open: menuOpen,
              onClose: closeMenu,
              align: "end",
              portal: true,
              compact: true,
              autoFocus: true,
              anchor: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                import_client5.Button,
                {
                  ref: menuButton,
                  className: "timeline-icon-button",
                  "aria-label": t("treeActions"),
                  title: t("treeActions"),
                  "aria-haspopup": "menu",
                  "aria-expanded": menuOpen,
                  onClick: toggleMenu,
                  children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconEllipsisOutlineRegular, { size: 18 })
                }
              ),
              items: [
                ...tree?.tasks.some((task2) => parents.has(task2.id)) ? [
                  {
                    id: "expand",
                    label: t("expandAll"),
                    icon: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconChevronDownOutlineRegular, { size: 16 })
                  },
                  {
                    id: "collapse",
                    label: t("collapseAll"),
                    icon: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconChevronRightOutlineRegular, { size: 16 })
                  }
                ] : [],
                {
                  id: "import",
                  label: t("importTree"),
                  icon: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconPlusOutlineRegular, { size: 16 }),
                  disabled: running
                },
                ...tree === void 0 ? [] : [
                  {
                    id: "export",
                    label: t("exportTree"),
                    icon: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconDownloadOutlineRegular, { size: 16 })
                  },
                  {
                    id: "remove",
                    label: t("deleteTree"),
                    icon: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconTrashOutlineRegular, { size: 16 }),
                    danger: true,
                    disabled: running
                  }
                ]
              ],
              onSelect: selectMenuItem
            }
          ) })
        ]
      }
    ),
    message === null ? null : /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "timeline-error", role: "alert", children: message }),
    /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
      TreeTransfer,
      {
        sessionId,
        mode: transfer,
        tree: transfer === "remove" ? view.trees.find((item) => item.id === deleteTarget?.id) ?? deleteTarget : tree,
        view,
        running,
        decimals,
        t,
        close: closeTransfer,
        importTree,
        removeTree,
        imported,
        removed
      },
      transfer
    ),
    tree === void 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "timeline-empty", children: [
      missing && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { role: "status", children: t("treeUnavailable") }),
        view.activeTreeId !== null && /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.Button, { variant: "outline", onClick: clearTree, children: t("openActiveTree") })
      ] }),
      !missing && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { children: t("emptyTasks") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("p", { className: "timeline-muted", children: t("planHint") }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
          import_client5.Button,
          {
            variant: "outline",
            disabled: running,
            title: running ? t("treeIdleRequired") : void 0,
            onClick: startImport,
            children: t("importTree")
          }
        )
      ] })
    ] }),
    tree !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "timeline-overview", "data-status": overall?.status ?? "pending", children: [
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "timeline-overview-title", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("strong", { children: t("progress") }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.Tag, { tone: statusTones[overall?.status ?? "pending"], children: t(overall?.status ?? "pending") })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(
          TaskActions,
          {
            playback,
            tree,
            status: overall?.status ?? "pending",
            request: requestTask,
            t,
            children: [
              /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                Progress,
                {
                  label: t("progress"),
                  value: overall?.progress ?? 0,
                  status: overall?.status ?? "pending",
                  decimals,
                  parts: overall?.parts,
                  t
                }
              ),
              /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("strong", { children: [
                formatProgress(overall?.progress ?? 0, decimals),
                /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("span", { children: "%" })
              ] })
            ]
          },
          tree.id
        ),
        /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("div", { className: "timeline-task-stats", children: [
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
            done,
            "/",
            leaves.length,
            " ",
            t("leafTasks")
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { children: [
            t("elapsed"),
            ": ",
            formatMinutes(Math.floor(elapsed / MINUTE_MS)),
            working ? /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)(import_jsx_runtime5.Fragment, { children: [
              " \xB7 ",
              /* @__PURE__ */ (0, import_jsx_runtime5.jsxs)("span", { className: "timeline-eta", children: [
                t("remaining"),
                ": ",
                remainingText,
                /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.Tooltip, { label: estimateHint, side: "top", maxWidth: 320, portal: true, openOnClick: true, children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(
                  import_client5.Button,
                  {
                    className: "timeline-icon-button timeline-estimate-help",
                    "aria-label": t("estimateHelp"),
                    children: /* @__PURE__ */ (0, import_jsx_runtime5.jsx)(import_client5.IconQuestionOutlineRegular, { size: 14 })
                  }
                ) })
              ] })
            ] }) : null
          ] })
        ] })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime5.jsx)("ul", { className: "timeline-tasks", children: rows(null) })
    ] })
  ] });
}

// packages/dsh-taskline-ui/src/client/timeline/Details.tsx
var import_react10 = require("react");
var import_client11 = require("@deepseek-ai/dsh-client-ui-primitives/client");

// packages/dsh-taskline-ui/src/client/timeline/ReportDetails.tsx
var import_react8 = require("react");
var import_client9 = require("@deepseek-ai/dsh-client-ui-primitives/client");

// packages/dsh-taskline-ui/src/client/timeline/DetailHeader.tsx
var import_client6 = require("@deepseek-ai/dsh-client-ui-primitives/client");
var import_jsx_runtime6 = require("react/jsx-runtime");
function DetailHeader({
  title,
  back,
  children,
  t
}) {
  return /* @__PURE__ */ (0, import_jsx_runtime6.jsxs)("header", { className: "timeline-detail-header", children: [
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(
      import_client6.Button,
      {
        className: "timeline-icon-button",
        "aria-label": t("back"),
        title: t("back"),
        "data-detail-back": true,
        onClick: back,
        children: /* @__PURE__ */ (0, import_jsx_runtime6.jsx)(import_client6.IconChevronLeftOutlineRegular, { size: 18 })
      }
    ),
    /* @__PURE__ */ (0, import_jsx_runtime6.jsx)("h2", { children: title }),
    children
  ] });
}

// packages/dsh-taskline-ui/src/client/timeline/Annotations.tsx
var import_react7 = require("react");
var import_client8 = require("@deepseek-ai/dsh-client-ui-primitives/client");

// packages/dsh-taskline-ui/src/client/timeline/Markdown.tsx
var import_react6 = require("react");
var import_client7 = require("@deepseek-ai/dsh-client-ui-primitives/client");
var import_jsx_runtime7 = require("react/jsx-runtime");
function Markdown({ text, t }) {
  const labels = (0, import_react6.useMemo)(
    () => ({
      code: {
        copyLabel: t("markdownCopy"),
        copiedLabel: t("markdownCopied"),
        toolbarLabels: {
          codeLabel: t("markdownCode"),
          wrapLabel: t("markdownWrap"),
          unwrapLabel: t("markdownUnwrap")
        }
      },
      footnotes: t("markdownFootnotes")
    }),
    [t]
  );
  return /* @__PURE__ */ (0, import_jsx_runtime7.jsx)("div", { className: "timeline-markdown", children: /* @__PURE__ */ (0, import_jsx_runtime7.jsx)(import_client7.MarkdownText, { text, labels, variant: "compact" }) });
}

// packages/dsh-taskline-ui/src/client/timeline/Annotations.tsx
var import_jsx_runtime8 = require("react/jsx-runtime");
function useAnnotationDraft(control) {
  const [draft, setDraft] = (0, import_react7.useState)(emptyDraft);
  return control ?? { draft, update: (patch) => {
    setDraft((current) => ({ ...current, ...patch }));
  } };
}
var controlStatuses = {
  applied: { labelKey: "controlApplied", tone: "success" },
  completed: { labelKey: "taskCompleted", tone: "success" },
  unavailable: { labelKey: "controlUnavailable", tone: "warning" },
  answered: { labelKey: "controlAnswered", tone: "warning" },
  superseded: { labelKey: "controlSuperseded", tone: "neutral" },
  waiting: { labelKey: "controlWaiting", tone: "info" },
  unknown: { labelKey: "controlDeliveryUnknown", tone: "warning" }
};
function annotationStatus(annotation) {
  if (annotation.control !== void 0)
    return controlStatuses[annotation.control.outcome?.status ?? (annotation.control.delivery === "unknown" ? "unknown" : "waiting")];
  return annotation.reply === null ? { labelKey: "annotationOpen", tone: "info" } : { labelKey: "annotationResolved", tone: "success" };
}
function Annotations({
  annotations,
  locale = "en",
  targetTitle,
  t
}) {
  const label = (0, import_react7.useId)();
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("section", { className: "timeline-annotations", "aria-labelledby": label, children: [
    /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("h3", { id: label, children: [
      t("annotations"),
      " ",
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "timeline-muted", children: annotations.length })
    ] }),
    annotations.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "timeline-muted", children: t("emptyAnnotations") }) : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("ol", { className: "timeline-annotation-list", "aria-live": "polite", children: annotations.map((annotation) => /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("li", { className: "timeline-annotation", "data-resolved": annotation.reply !== null, children: [
      targetTitle === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("p", { className: "timeline-annotation-target", children: targetTitle(annotation.target) }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "timeline-annotation-heading", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("strong", { children: t(annotation.control === void 0 ? "annotationUser" : "controlRequest") }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("time", { dateTime: new Date(annotation.createdAt).toISOString(), children: new Date(annotation.createdAt).toLocaleString(locale) }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_client8.Tag, { tone: annotationStatus(annotation).tone, children: t(annotationStatus(annotation).labelKey) })
      ] }),
      /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Markdown, { text: annotation.text, t }),
      annotation.reply === null ? null : /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "timeline-annotation-reply", children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { className: "timeline-annotation-heading", children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("strong", { children: t("annotationAgent") }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("time", { dateTime: new Date(annotation.reply.createdAt).toISOString(), children: new Date(annotation.reply.createdAt).toLocaleString(locale) })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(Markdown, { text: annotation.reply.text, t })
      ] })
    ] }, annotation.id)) })
  ] });
}
function DiscussionHistory({
  view,
  locale = "en",
  open,
  onToggle,
  t
}) {
  const targetTitle = (0, import_react7.useCallback)((target) => {
    if (target.kind === "report") {
      const report = view.reports.find((item) => item.id === target.report);
      return report === void 0 ? t("detailUnavailable") : /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
        t("levelSummary", { level: report.level + 1, period: formatPeriod(savedPeriod(report) ?? report.end - report.start) }),
        ": ",
        new Date(report.start).toLocaleString(locale),
        " \u2013 ",
        new Date(report.end).toLocaleString(locale)
      ] });
    }
    const tree = view.trees.find((item) => item.id === target.tree);
    return target.kind === "tree" ? `${t("tasks")}: ${tree?.title ?? t("detailUnavailable")}` : `${tree?.title ?? ""} \xB7 ${tree?.tasks.find((item) => item.id === target.task)?.title ?? t("detailUnavailable")}`;
  }, [locale, t, view.reports, view.trees]);
  if (view.annotations.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
    "details",
    {
      className: "timeline-discussion-history",
      open,
      onToggle: (event) => {
        if (event.currentTarget.open !== open) onToggle(event.currentTarget.open);
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("summary", { children: [
          t("discussionHistory"),
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("span", { className: "timeline-tab-count", children: view.annotations.length })
        ] }),
        open ? /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
          Annotations,
          {
            locale,
            annotations: view.annotations.toReversed().sort((a, b) => b.createdAt - a.createdAt),
            targetTitle,
            t
          }
        ) : null
      ]
    }
  );
}
function AnnotationEditor({
  target,
  draft: { open, text, id: id2, busy, messageKey },
  update,
  save,
  t
}) {
  const label = (0, import_react7.useId)();
  const input = (0, import_react7.useRef)(null);
  const sending = (0, import_react7.useRef)(false);
  (0, import_react7.useEffect)(() => {
    if (open) input.current?.focus();
  }, [open]);
  const submit = async (event) => {
    event.preventDefault();
    if (sending.current || busy || !text.trim()) return;
    sending.current = true;
    const identity = id2 ?? newId("note");
    update({ id: identity, busy: true, messageKey: null });
    try {
      const result = await save({ id: identity, target, text: text.trim() });
      update({ ...emptyDraft, messageKey: result.notified ? "annotationSaved" : "annotationNotifyFailed" });
    } catch {
      update({ busy: false, messageKey: "annotationSaveFailed" });
    } finally {
      sending.current = false;
    }
  };
  const cancel = (0, import_react7.useCallback)(() => {
    update(emptyDraft);
  }, [update]);
  return /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(import_jsx_runtime8.Fragment, { children: [
    open ? /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)(
      "form",
      {
        className: "timeline-annotation-editor",
        onSubmit: (event) => {
          void submit(event);
        },
        "aria-busy": busy,
        children: [
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)("label", { htmlFor: `${label}-input`, children: t("addAnnotation") }),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
            "textarea",
            {
              id: `${label}-input`,
              ref: input,
              value: text,
              maxLength: 4e3,
              rows: 4,
              placeholder: t("annotationPlaceholder"),
              disabled: busy,
              onChange: (event) => {
                update({ text: event.currentTarget.value, id: null, messageKey: null });
              }
            }
          ),
          /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("div", { children: [
            /* @__PURE__ */ (0, import_jsx_runtime8.jsxs)("span", { className: "timeline-annotation-count", children: [
              text.length,
              " / 4,000"
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_client8.Button, { type: "button", disabled: busy, onClick: cancel, children: t("cancelAnnotation") }),
            /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(import_client8.Button, { type: "submit", disabled: busy || !text.trim(), children: t("saveAnnotation") })
          ] })
        ]
      }
    ) : null,
    messageKey === null ? null : /* @__PURE__ */ (0, import_jsx_runtime8.jsx)(
      "p",
      {
        className: messageKey === "annotationSaveFailed" ? "timeline-error" : "timeline-muted",
        role: messageKey === "annotationSaveFailed" ? "alert" : "status",
        children: t(messageKey)
      }
    )
  ] });
}

// packages/dsh-taskline-ui/src/client/timeline/ReportDetails.tsx
var import_jsx_runtime9 = require("react/jsx-runtime");
function ReportDetails({
  view,
  locale = "en",
  reportId: reportId2,
  openReport,
  back,
  annotate,
  annotationDraft,
  t
}) {
  const draft = useAnnotationDraft(annotationDraft);
  const noteOpen = draft.draft.open;
  const report = view.reports.find((item) => item.id === reportId2);
  const period = report === void 0 ? void 0 : savedPeriod(report);
  const toggleNote = (0, import_react8.useCallback)(() => {
    draft.update({ open: !noteOpen });
  }, [draft, noteOpen]);
  return /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
    "section",
    {
      className: "timeline-details timeline-summary timeline-detail-layout",
      "data-level": report?.level,
      "aria-label": t("details"),
      children: [
        report === void 0 && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(DetailHeader, { title: t("details"), back, t }),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("p", { className: "timeline-muted", children: t("selectReport") })
        ] }),
        report !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(import_jsx_runtime9.Fragment, { children: [
          /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(DetailHeader, { title: `${t("rollup")} \xB7 ${t("level")} ${report.level + 1}`, back, t, children: /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "timeline-muted", children: formatDuration(report.end - report.start) }) }),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("div", { className: "timeline-detail-scroll", children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("p", { className: "timeline-muted", children: [
              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("time", { dateTime: new Date(report.start).toISOString(), children: new Date(report.start).toLocaleString(locale) }),
              " ",
              "\u2013",
              " ",
              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("time", { dateTime: new Date(report.end).toISOString(), children: new Date(report.end).toLocaleString(locale) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("p", { className: "timeline-report-meta", children: [
              report.toolCount,
              " ",
              t("toolCalls"),
              period === void 0 ? null : ` \xB7 ${t("savedPeriod")}: ${formatPeriod(period)}`,
              report.workMs === void 0 || report.workMs === period ? null : ` \xB7 ${t("coveredWork")}: ${formatDuration(report.workMs)}`
            ] }),
            ["progress", "uncertainties", "userActions"].map(
              (key) => report.summary[key].length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("section", { "data-section": key, children: [
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("h4", { children: t(key === "progress" ? "reportProgress" : key) }),
                /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("ul", { children: report.summary[key].map((line) => /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("li", { children: line }, line)) })
              ] }, key)
            ),
            report.children.length === 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("details", { className: "timeline-report-children", children: [
              /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("summary", { children: [
                t("children"),
                " \xB7 ",
                report.children.length
              ] }),
              /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("div", { className: "timeline-report-list", children: report.children.map((id2) => {
                const child = view.reports.find((item) => item.id === id2);
                return child === void 0 ? null : /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
                  "button",
                  {
                    className: "timeline-report-link",
                    "data-report-id": id2,
                    "data-level": child.level,
                    onClick: () => {
                      openReport(id2);
                    },
                    children: [
                      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "timeline-level-dot", "aria-hidden": "true" }),
                      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { className: "timeline-report-link-copy", children: child.summary.progress[0] }),
                      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("time", { dateTime: `PT${Math.max(0, Math.floor((child.end - child.start) / 1e3))}S`, children: formatDuration(child.end - child.start) }),
                      /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_client9.IconChevronRightOutlineRegular, { size: 14 })
                    ]
                  },
                  id2
                );
              }) })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
              Annotations,
              {
                locale,
                annotations: view.annotations.filter(
                  (annotation) => annotation.target.kind === "report" && annotation.target.report === report.id
                ),
                t
              }
            )
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)("footer", { className: "timeline-detail-actions", children: [
            /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(
              AnnotationEditor,
              {
                target: { kind: "report", report: report.id },
                ...draft,
                save: annotate,
                t
              }
            ),
            /* @__PURE__ */ (0, import_jsx_runtime9.jsxs)(
              import_client9.Button,
              {
                className: "timeline-task-action timeline-report-note",
                "aria-pressed": noteOpen,
                "aria-expanded": noteOpen,
                onClick: toggleNote,
                children: [
                  /* @__PURE__ */ (0, import_jsx_runtime9.jsx)(import_client9.IconListPenOutlineRegular, { size: 18 }),
                  /* @__PURE__ */ (0, import_jsx_runtime9.jsx)("span", { children: t("addAnnotation") })
                ]
              }
            )
          ] })
        ] })
      ]
    }
  );
}

// packages/dsh-taskline-ui/src/client/timeline/TaskHistory.tsx
var import_react9 = require("react");
var import_client10 = require("@deepseek-ai/dsh-client-ui-primitives/client");
var import_jsx_runtime10 = require("react/jsx-runtime");
function TaskHistory({
  task: task2,
  decimals,
  locale = "en",
  t
}) {
  const [open, setOpen] = (0, import_react9.useState)(false);
  return /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)(
    "details",
    {
      className: "timeline-task-history",
      open,
      onToggle: (event) => {
        setOpen(event.currentTarget.open);
      },
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("summary", { children: [
          t("taskHistory"),
          " ",
          /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("span", { className: "timeline-tab-count", children: task2.history.length })
        ] }),
        !open ? null : task2.history.length === 0 ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { className: "timeline-muted", children: t("emptyTaskHistory") }) : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("ol", { className: "timeline-annotation-list", children: task2.history.toReversed().map((revision, index) => /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("li", { className: "timeline-annotation", children: [
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { className: "timeline-annotation-heading", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("time", { dateTime: new Date(revision.at).toISOString(), children: new Date(revision.at).toLocaleString(locale) }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(import_client10.Tag, { tone: statusTones[revision.status], children: t(revision.status) })
          ] }),
          revision.title === task2.title ? null : /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("p", { children: revision.title }),
          /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("dl", { className: "timeline-task-metrics", children: [
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dt", { children: t("progress") }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("dd", { children: [
                revision.previousProgress === null || formatProgress(revision.previousProgress, decimals) === formatProgress(revision.progress, decimals) ? "" : `${formatProgress(revision.previousProgress, decimals)}% \u2192 `,
                formatProgress(revision.progress, decimals),
                "%"
              ] })
            ] }),
            /* @__PURE__ */ (0, import_jsx_runtime10.jsxs)("div", { children: [
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dt", { children: t("durationWeight") }),
              /* @__PURE__ */ (0, import_jsx_runtime10.jsx)("dd", { children: formatWeight(revision.weight) })
            ] })
          ] }),
          revision.description ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Markdown, { text: revision.description, t }) : null,
          revision.note ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Markdown, { text: revision.note, t }) : null,
          revision.details ? /* @__PURE__ */ (0, import_jsx_runtime10.jsx)(Markdown, { text: revision.details, t }) : null
        ] }, task2.history.length - index)) })
      ]
    }
  );
}

// packages/dsh-taskline-ui/src/client/timeline/Details.tsx
var import_jsx_runtime11 = require("react/jsx-runtime");
function Details({
  view,
  taskline,
  locale = "en",
  target,
  decimals,
  back,
  open,
  requestTask,
  playback,
  setPriority,
  annotate,
  annotationDraft,
  t
}) {
  const openReport = (0, import_react10.useCallback)((report) => {
    open({ kind: "report", report });
  }, [open]);
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "timeline-detail-page", children: target.kind === "report" ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
    ReportDetails,
    {
      locale,
      view,
      reportId: target.report,
      openReport,
      t,
      back,
      annotate,
      annotationDraft
    },
    target.report
  ) : /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
    TaskDetails,
    {
      taskline,
      locale,
      view,
      target,
      decimals,
      back,
      requestTask,
      playback,
      setPriority,
      annotate,
      annotationDraft,
      t
    },
    `${target.tree}:${target.task}`
  ) });
}
function TaskDetails({
  view,
  taskline,
  locale = "en",
  target,
  decimals,
  back,
  requestTask,
  playback,
  setPriority,
  annotate,
  annotationDraft,
  t
}) {
  const draft = useAnnotationDraft(annotationDraft);
  const noteOpen = draft.draft.open;
  const tree = view.trees.find((tree2) => tree2.id === target.tree);
  const task2 = tree?.tasks.find((task3) => task3.id === target.task);
  const toggleNote = (0, import_react10.useCallback)(() => {
    draft.update({ open: !noteOpen });
  }, [draft, noteOpen]);
  const choosePriority = (0, import_react10.useCallback)(async (priority) => {
    if (tree === void 0 || task2 === void 0) return;
    await setPriority({ tree: tree.id, task: task2.id, priority });
  }, [setPriority, task2, tree]);
  if (tree === void 0 || task2 === void 0)
    return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(import_jsx_runtime11.Fragment, { children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(DetailHeader, { title: t("details"), back, t }),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { role: "status", children: t("detailUnavailable") })
    ] });
  const measure = measureAll(tree.tasks).get(task2.id);
  const group = tree.tasks.some((child) => child.parent === task2.id && child.status !== "retired");
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("article", { className: "timeline-detail-layout", "aria-label": t("details"), children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(DetailHeader, { title: task2.title, back, t, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(import_client11.Tag, { tone: statusTones[measure?.status ?? task2.status], children: t(measure?.status ?? task2.status) }) }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { className: "timeline-detail-scroll", children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "timeline-eyebrow", children: tree.title }),
      task2.description ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Markdown, { text: task2.description, t }) : null,
      task2.note ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Markdown, { text: task2.note, t }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("dl", { className: "timeline-task-metrics", children: [
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("dt", { children: t("progress") }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("dd", { children: [
            formatProgress(measure?.progress ?? 0, decimals),
            "%"
          ] })
        ] }),
        /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("dt", { children: [
            t("durationWeight"),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(import_client11.Tooltip, { label: t("weightHint"), side: "top", maxWidth: 320, portal: true, openOnClick: true, children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(import_client11.Button, { className: "timeline-icon-button timeline-estimate-help", "aria-label": t("weightHint"), children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(import_client11.IconQuestionOutlineRegular, { size: 14 }) }) })
          ] }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("dd", { children: formatWeight(task2.timeShare) })
        ] }),
        group ? null : /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("div", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("dt", { children: t("completedUnits") }),
          /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("dd", { children: [
            task2.done[0],
            " / ",
            task2.done[1]
          ] })
        ] })
      ] }),
      task2.details ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Markdown, { text: task2.details, t }) : null,
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        Annotations,
        {
          locale,
          annotations: view.annotations.filter(
            (annotation) => annotation.target.kind === "task" && annotation.target.tree === tree.id && annotation.target.task === task2.id
          ),
          t
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        TaskFolds,
        {
          folds: taskline,
          timelineId: task2.id,
          t
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(TaskHistory, { locale, task: task2, decimals, t })
    ] }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("footer", { className: "timeline-detail-actions", children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        AnnotationEditor,
        {
          target: { kind: "task", tree: tree.id, task: task2.id },
          ...draft,
          save: annotate,
          t
        }
      ),
      /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(
        TaskActions,
        {
          playback,
          tree,
          task: task2,
          status: measure?.status ?? task2.status,
          request: requestTask,
          setPriority: choosePriority,
          annotationOpen: noteOpen,
          annotate: toggleNote,
          t
        },
        `${tree.id}:${task2.id}`
      )
    ] })
  ] });
}
function TaskFolds({ folds, timelineId, t }) {
  const [openUnit, setOpenUnit] = (0, import_react10.useState)(null);
  const rows = (0, import_react10.useMemo)(() => {
    if (!folds || timelineId === null) return [];
    const number = folds.tasks.find((task2) => task2.timelineId === timelineId)?.id;
    if (number === void 0) return [];
    return folds.folds.filter((fold) => fold.taskId === number);
  }, [folds, timelineId]);
  if (rows.length === 0) return null;
  return /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("section", { className: "timeline-task-folds", "data-task-folds": true, children: [
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("p", { className: "timeline-eyebrow", children: `${rows.length} \u25B8 ${t("details")}` }),
    /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("ul", { children: rows.map((fold) => /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)("li", { children: [
      /* @__PURE__ */ (0, import_jsx_runtime11.jsxs)(
        "button",
        {
          type: "button",
          className: "timeline-fold-row",
          "data-open": openUnit === fold.unitId || void 0,
          onClick: () => {
            setOpenUnit((current) => current === fold.unitId ? null : fold.unitId);
          },
          children: [
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("span", { className: "timeline-fold-title", children: fold.title || fold.unitId }),
            /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(import_client11.Tag, { tone: "quiet", children: `${fold.kind} \xB7 ${fold.tokens} tok` })
          ]
        }
      ),
      openUnit === fold.unitId && fold.summary ? /* @__PURE__ */ (0, import_jsx_runtime11.jsx)("div", { className: "timeline-fold-summary", children: /* @__PURE__ */ (0, import_jsx_runtime11.jsx)(Markdown, { text: fold.summary, t }) }) : null
    ] }, fold.unitId)) })
  ] });
}

// packages/dsh-taskline-ui/src/client/timeline/Panel.tsx
var import_jsx_runtime12 = require("react/jsx-runtime");
function Panel({
  sessionId,
  useProjection,
  useStore,
  actions,
  useClock,
  useLocale,
  useSettings,
  t,
  useSession,
  requestTask,
  setPriority,
  annotate,
  useTabInfo,
  useSelection,
  consumeSelection,
  importTree,
  removeTree,
  readTaskline
}) {
  const id2 = (0, import_react11.useId)();
  const locale = useLocale((value) => value.active);
  const container = (0, import_react11.useRef)(null);
  const restore = (0, import_react11.useRef)(null);
  const view = useProjection("timeline");
  const settings = useSettings((value) => value.value);
  const state = useStore((value) => value);
  const now = useClock((value) => value);
  const playback = { annotations: view?.annotations ?? [], trees: view?.trees ?? [], now };
  const running = useSession((value) => value.running);
  const selection = useSelection((value) => value === sessionId ? value : null);
  (0, import_react11.useLayoutEffect)(() => {
    if (selection === null) return;
    actions.update({ tree: null, tab: "tasks", details: { tasks: [], timeline: [] } });
    consumeSelection();
  }, [selection]);
  const tabInfo = useTabInfo();
  const [taskline, setTaskline] = (0, import_react11.useState)(null);
  (0, import_react11.useLayoutEffect)(() => {
    if (typeof readTaskline !== "function") return;
    let live = true;
    const pull = () => {
      void readTaskline().then((read) => {
        if (live) setTaskline(read);
      }).catch(() => void 0);
    };
    pull();
    const timer = window.setInterval(pull, 2e4);
    return () => {
      live = false;
      window.clearInterval(timer);
    };
  }, [readTaskline]);
  const pages = state.details[state.tab];
  const page = pages.at(-1);
  const draftKey = JSON.stringify(page?.target);
  (0, import_react11.useLayoutEffect)(() => {
    const root = container.current;
    const page2 = restore.current;
    if (root === null || page2 === null) return;
    restore.current = null;
    const target = page2.target;
    const control = target === null ? root.querySelector("[data-detail-back]") : [...root.querySelectorAll("[data-task-id],[data-report-id]")].find(
      (button) => target.kind === "task" ? button.dataset.taskId === target.task && button.dataset.treeId === target.tree : button.dataset.reportId === target.report
    );
    control?.closest("details")?.setAttribute("open", "");
    (root.querySelector(".timeline-detail-scroll") ?? root).scrollTop = page2.scrollTop;
    (control ?? root.querySelector("[role=tabpanel]"))?.focus({ preventScroll: true });
  }, [pages]);
  const open = (0, import_react11.useCallback)((target) => {
    const root = container.current;
    restore.current = { scrollTop: 0, target: null };
    actions.update({
      details: {
        ...state.details,
        [state.tab]: [
          ...pages,
          {
            target,
            scrollTop: (root.querySelector(".timeline-detail-scroll") ?? root).scrollTop
          }
        ]
      }
    });
  }, [actions, pages, state.details, state.tab]);
  const back = (0, import_react11.useCallback)((previous) => {
    restore.current = previous;
    actions.update({ details: { ...state.details, [state.tab]: pages.slice(0, -1) } });
  }, [actions, pages, state.details, state.tab]);
  const closePage = (0, import_react11.useCallback)(() => {
    if (page === void 0) return;
    back(page);
  }, [back, page]);
  const openTask = (0, import_react11.useCallback)((tree, task2) => {
    open({ kind: "task", tree, task: task2 });
  }, [open]);
  const openReport = (0, import_react11.useCallback)((report) => {
    open({ kind: "report", report });
  }, [open]);
  const removeTreeAndForget = (0, import_react11.useCallback)(async (tree) => {
    const result = await removeTree(tree);
    actions.forgetTree(tree);
    return result;
  }, [actions, removeTree]);
  const toggleHistory = (0, import_react11.useCallback)((historyOpen) => {
    actions.update({ historyOpen });
  }, [actions]);
  const tabIds = ["tasks", "timeline"];
  return /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
    "div",
    {
      className: "dsh-timeline",
      "data-panel": "taskline-enhanced",
      "data-detail": page?.target.kind,
      ref: container,
      "data-timeline-dock-open": tabInfo.sidebar.expanded && tabInfo.tab.visible,
      children: [
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("header", { className: "timeline-panel-header", children: /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("span", { children: [
          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("strong", { children: t("title") }),
          /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("small", { children: t("guide") })
        ] }) }),
        /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("div", { className: "timeline-tabs", role: "tablist", "aria-label": t("title"), children: tabIds.map((tab) => /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(
          "button",
          {
            id: `${id2}-${tab}`,
            "data-tab": tab,
            role: "tab",
            type: "button",
            "aria-selected": state.tab === tab,
            "aria-controls": `${id2}-content`,
            tabIndex: state.tab === tab ? 0 : -1,
            onClick: () => {
              actions.update({ tab });
            },
            onKeyDown: (event) => {
              const index = tabIds.indexOf(tab);
              const next = event.key === "Home" ? tabIds[0] : event.key === "End" ? tabIds[1] : event.key === "ArrowRight" || event.key === "ArrowLeft" ? tabIds[(index + 1) % tabIds.length] : void 0;
              if (next === void 0) return;
              event.preventDefault();
              actions.update({ tab: next });
              event.currentTarget.parentElement?.querySelector(`[data-tab="${next}"]`)?.focus();
            },
            children: [
              t(tab === "tasks" ? "tasks" : "reports"),
              tab === "timeline" && view !== void 0 ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("span", { className: "timeline-tab-count", "aria-hidden": "true", children: view.reports.filter((report) => report.source !== "no-activity").length }) : null
            ]
          },
          tab
        )) }),
        view === void 0 && /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { role: "status", children: t("loading") }),
        view !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("div", { role: "tabpanel", id: `${id2}-content`, "aria-labelledby": `${id2}-${state.tab}`, tabIndex: 0, children: [
          page !== void 0 && /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
            Details,
            {
              taskline,
              locale,
              view,
              target: page.target,
              decimals: settings?.progressDecimals ?? 2,
              back: closePage,
              open,
              requestTask,
              playback,
              setPriority,
              annotate,
              annotationDraft: {
                draft: state.drafts[draftKey] ?? emptyDraft,
                update: (patch) => {
                  actions.draft(draftKey, patch);
                }
              },
              t
            }
          ),
          page === void 0 && state.tab === "tasks" && /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
            TaskTree,
            {
              sessionId,
              taskline,
              view,
              state,
              now,
              decimals: settings?.progressDecimals ?? 2,
              segmented: settings?.segmentedProgress ?? true,
              update: actions.update,
              toggle: actions.toggle,
              openTask,
              requestTask,
              playback,
              running,
              importTree,
              removeTree: removeTreeAndForget,
              t
            }
          ),
          page === void 0 && state.tab !== "tasks" && /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)(import_jsx_runtime12.Fragment, { children: [
            settings?.reportsEnabled === false ? /* @__PURE__ */ (0, import_jsx_runtime12.jsx)("p", { className: "timeline-notice", role: "status", children: t("reportsDisabled") }) : null,
            view.error ? /* @__PURE__ */ (0, import_jsx_runtime12.jsxs)("p", { className: "timeline-error", role: "alert", children: [
              t("failed"),
              " ",
              view.error
            ] }) : null,
            /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
              Schedule,
              {
                locale,
                cadence: settings ?? defaultReportCadence,
                view,
                state,
                now,
                update: actions.update,
                openReport,
                t
              }
            )
          ] }),
          page === void 0 && /* @__PURE__ */ (0, import_jsx_runtime12.jsx)(
            DiscussionHistory,
            {
              locale,
              view,
              open: state.historyOpen,
              onToggle: toggleHistory,
              t
            }
          )
        ] })
      ]
    }
  );
}

// packages/dsh-taskline-ui/src/client/timeline/clock.ts
function startMinuteClock(update) {
  const tick = () => {
    update(minuteAt(Date.now()));
    timer = setTimeout(tick, MINUTE_MS - Date.now() % MINUTE_MS);
  };
  let timer = setTimeout(tick, MINUTE_MS - Date.now() % MINUTE_MS);
  return () => {
    clearTimeout(timer);
  };
}

// packages/dsh-taskline-ui/src/client/cover.tsx
var import_jsx_runtime13 = require("react/jsx-runtime");
var OFFICIAL_TIMELINE_ID = "@deepseek-ai/dsh-timeline";
var name = "taskline-ui";
var inject = ["slots", "connection", "locale", "configForms"];
function apply(ctx) {
  const viewStore = createViewStore();
  const clock = (0, import_dsh_client_store2.createSnapshotStore)(minuteAt(Date.now()));
  const stopClock = startMinuteClock((time) => {
    clock.set(time);
  });
  const selection = (0, import_dsh_client_store2.createSnapshotStore)(null);
  const settingsForm = ctx.configForms?.get?.(TIMELINE_CONFIG_ID);
  const bind = (source) => (selector) => (0, import_react12.useSyncExternalStore)(
    (onChange) => source.subscribe(onChange),
    () => selector(source.getSnapshot())
  );
  const useLocale = bind(ctx.locale);
  const useClock = bind(clock);
  const useSelection = bind(selection);
  const useSettings = bind(settingsForm ?? { getSnapshot: () => ({ value: null }), subscribe: () => () => {
  } });
  ctx.slots.inject("sidebar.right.pane.tab", () => ctx.slots.register(
    {
      name: "sidebar.right.pane.tab",
      key: OFFICIAL_TIMELINE_ID,
      priority: -1,
      locale: "timeline",
      store: viewStore,
      inject: (sessionId) => ({
        readTaskline: () => callRead(ctx, sessionId),
        useLocale,
        useClock,
        useSelection,
        useSettings
      })
    },
    TimelinePanelCover
  ));
  ctx.effect(() => stopClock, "taskline-ui: minute clock");
}
function TimelinePanelCover(props) {
  const PanelAny = Panel;
  return /* @__PURE__ */ (0, import_jsx_runtime13.jsx)(PanelAny, { ...props });
}
async function callRead(ctx, sessionId) {
  const result = await ctx.connection.rpc.call("/taskline", "read", { sessionId });
  if (!result.ok || typeof result.value !== "object" || result.value === null) {
    throw new Error(result.error?.message ?? "taskline read failed");
  }
  const value = result.value;
  return { tasks: value.tasks ?? [], folds: value.folds ?? [] };
}

		return module.exports;
	}
});
