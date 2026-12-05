#!/usr/bin/env bash
# Shared scaffolding for the headless checks: a throwaway DSH_HOME with the shipped
# `headless` profile, this checkout's bundle, and a MiniMax route. Sourced by
# headless-mount.sh and headless-partial.sh; not meant to run directly.
#
# Expects ROOT (repo root) and DSH_HOME to be set; sets PROFILE, OVERLAY and KEY_REF.

PROFILE=h
OVERLAY="$DSH_HOME/thresholds.yml"
KEY_REF="${MINIMAX_KEY_REF:-MINIMAX_CN_API_KEY}"
export DSH_HOME

headless_setup() {
  # $1 = declared context window for the model (default 200000)
  # $2 = "no-plugin" to leave the stock engine in place (baseline runs)
  local window="${1:-200000}"
  rm -rf "$DSH_HOME"
  mkdir -p "$DSH_HOME"
  dsh --profile "$PROFILE" --from-default-profile headless --help >/dev/null 2>&1
  if [ "${2:-}" != "no-plugin" ]; then
    dsh plugin --profile "$PROFILE" add "file:$ROOT/packages/dsh-taskline" >/dev/null 2>&1
  fi
  local profile_dir="$DSH_HOME/profiles/$PROFILE"
  python3 - "$profile_dir" "$KEY_REF" "$window" <<'PY'
import os, sys, yaml
profile_dir, key_ref, window = sys.argv[1], sys.argv[2], int(sys.argv[3])
patch = [{
    'id': 'llm-pi-ai',
    'config': {'providers': {'minimax-cn': {
        'apiKeyEnv': key_ref,
        'reasoning': 'high',
        'models': [{
            'id': 'MiniMax-M3.1-Flash', 'name': 'MiniMax-M3.1-Flash',
            'contextWindow': window, 'maxTokens': 32000, 'input': ['text'],
            'reasoningEfforts': {'high': 'high', 'max': 'max'},
        }],
    }}},
}, {
    'id': 'agent-default-model',
    'config': {'provider': 'minimax-cn', 'model': 'MiniMax-M3.1-Flash', 'reasoningEffort': 'max'},
}]
with open(os.path.join(profile_dir, 'cordis.patch.yml'), 'w') as handle:
    yaml.safe_dump(patch, handle, sort_keys=False, allow_unicode=True)
PY
}

# Write the --patch overlay that lowers the pressure thresholds on the core entry.
headless_overlay() {
  python3 - "$OVERLAY" "$@" <<'PY'
import sys, yaml
overlay, soft, hard, wait = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), int(sys.argv[4])
with open(overlay, 'w') as handle:
    yaml.safe_dump([{'id': 'taskline', 'config': {'pressure': {
        'softRatio': soft, 'hardRatio': hard, 'nudgeWaitTurns': wait, 'autoFold': True,
    }}}], handle, sort_keys=False, allow_unicode=True)
PY
}

headless_key() {
  if [ -z "${!KEY_REF:-}" ]; then
    KEY="$(python3 -c "import yaml,os;print(yaml.safe_load(open(os.path.expanduser('~/.dsh/.credentials.yaml')))['refs']['$KEY_REF'])")"
    export "$KEY_REF=$KEY"
  fi
}

# Run one task in the profile; `--session-id` resumes when SESSION_ID is set.
headless_run() {
  local label="$1" task="$2"
  if [ -n "${SESSION_ID:-}" ]; then
    dsh --profile "$PROFILE" --patch "$OVERLAY" --session-id "$SESSION_ID" "$task" >/dev/null 2>"$DSH_HOME/$label.err" \
      || { echo "$label run failed:"; grep -v '^\s*at ' "$DSH_HOME/$label.err" | tail -5; exit 1; }
  else
    dsh --profile "$PROFILE" --patch "$OVERLAY" "$task" >/dev/null 2>"$DSH_HOME/$label.err" \
      || { echo "$label run failed:"; grep -v '^\s*at ' "$DSH_HOME/$label.err" | tail -5; exit 1; }
  fi
  SESSION_FILE="$(ls -t "$DSH_HOME"/sessions/*/*/session.v4.jsonl.zstd | head -1)"
  SESSION_ID="$(basename "$(dirname "$SESSION_FILE")")"
}
