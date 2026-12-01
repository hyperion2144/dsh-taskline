#!/usr/bin/env bash
# Shared scaffolding for the headless checks: a throwaway DSH_HOME with the shipped
# `headless` profile, this checkout's bundle, and one model route. Sourced by
# the headless-*.sh scenarios and cache-bench.sh; not meant to run directly.
#
# Expects ROOT (repo root) and DSH_HOME to be set; sets PROFILE, OVERLAY, MODEL_ID
# and KEY_REFS (the credential references the route's accounts are read from).
#
# ROUTE picks the route:
#   minimax      llm-pi-ai, provider minimax-cn, MiniMax-M3.1-Flash (the default)
#   commandcode  the Command Code provider plugin, deepseek/deepseek-v4.1-flash
#                served from the account its modelAccountRules name, as in the
#                desktop profile (COMMANDCODE_KEY_REF, COMMANDCODE_API_KEY_2 by default)

PROFILE=h
OVERLAY="$DSH_HOME/thresholds.yml"
case "${ROUTE:-minimax}" in
  minimax)
    MODEL_ID="MiniMax-M3.1-Flash"
    KEY_REFS="${MINIMAX_KEY_REF:-MINIMAX_CN_API_KEY}"
    ;;
  commandcode)
    MODEL_ID="deepseek/deepseek-v4.1-flash"
    KEY_REFS="COMMANDCODE_API_KEY ${COMMANDCODE_KEY_REF:-COMMANDCODE_API_KEY_2}"
    ;;
  *)
    echo "unknown ROUTE: ${ROUTE:-}" >&2
    return 2 2>/dev/null || exit 2
    ;;
esac
export DSH_HOME

headless_setup() {
  # $1 = declared context window for the model (default 200000)
  # The lines taskline draws are on the usable window: the declared one less the
  # output each request reserves (the header's maxTokens: 65,536 on the
  # commandcode route, never more than the declared window). A scenario meant to
  # run on 60k usable declares 126k; the benchmarks declare what they measure.
  # $2 = "no-plugin" to leave the stock engine in place (baseline runs)
  local window="${1:-200000}"
  rm -rf "$DSH_HOME"
  mkdir -p "$DSH_HOME"
  dsh --profile "$PROFILE" --from-default-profile headless --help >/dev/null 2>&1
  if [ "${ROUTE:-minimax}" = commandcode ]; then
    # The provider plugin the desktop profile has, linked from its install.
    dsh plugin --profile "$PROFILE" add "file:$HOME/.dsh/profiles/desktop/node_modules/@mars-sea/dsh-commandcode-provider" >/dev/null 2>&1
  fi
  if [ "${2:-}" != "no-plugin" ]; then
    dsh plugin --profile "$PROFILE" add "file:$ROOT/packages/dsh-taskline" >/dev/null 2>&1
  fi
  local profile_dir="$DSH_HOME/profiles/$PROFILE"
  python3 - "$profile_dir" "${ROUTE:-minimax}" "$MODEL_ID" "$window" $KEY_REFS <<'PY'
import os, sys, yaml
profile_dir, route, model, window = sys.argv[1], sys.argv[2], sys.argv[3], int(sys.argv[4])
refs = sys.argv[5:]
if route == "commandcode":
    config = {
        "apiKeyEnv": refs[0],
        "webSearch": False,
        # The declared window the check meters and compacts on.
        "contextWindowOverrides": {model: window},
        # The per-turn output cap. The stock engine reserves the request's max_tokens
        # (131,072 on this route by default) out of the window before it can compact:
        # with a 200k window that leaves it no pressure budget, and it never compacts
        # on its own (r34: only the provider's overflow recovery did).
        "maxOutputTokens": 65536,
    }
    if len(refs) > 1:
        # The second account serves this model, as the desktop profile routes it.
        config["accounts"] = [{"label": "account 2", "apiKeyEnv": refs[1]}]
        config["modelAccountRules"] = [{"account": refs[1], "models": [model]}]
    patch = [{
        "id": "llm-commandcode",
        "name": "@mars-sea/dsh-commandcode-provider",
        "config": config,
    }, {
        "id": "agent-default-model",
        "config": {"provider": "commandcode", "model": model, "reasoningEffort": "max"},
    }]
else:
    patch = [{
        "id": "llm-pi-ai",
        "config": {"providers": {"minimax-cn": {
            "apiKeyEnv": refs[0],
            "reasoning": "high",
            "models": [{
                "id": model, "name": model,
                "contextWindow": window, "maxTokens": 32000, "input": ["text"],
                "reasoningEfforts": {"high": "high", "max": "max"},
            }],
        }}},
    }, {
        "id": "agent-default-model",
        "config": {"provider": "minimax-cn", "model": model, "reasoningEffort": "max"},
    }]
with open(os.path.join(profile_dir, "cordis.patch.yml"), "w") as handle:
    yaml.safe_dump(patch, handle, sort_keys=False, allow_unicode=True)
PY
}

# Write the --patch overlay that sets compress settings on the core entry.
# $1 = the growth gate in tokens, $2 = the hard line as a fraction of the window.
#   $3.. (optional) flags: "fills-gaps" turns on fold.engineFillsGaps.
headless_overlay() {
  python3 - "$OVERLAY" "$@" <<'PY'
import sys, yaml
overlay, growth, hard = sys.argv[1], int(sys.argv[2]), float(sys.argv[3])
config = {'compress': {'nudgeGrowthTokens': growth, 'hardRatio': hard}}
flags = sys.argv[4:]
if flags and 'fills-gaps' in flags:
    config['fold'] = {'engineFillsGaps': True}
with open(overlay, 'w') as handle:
    yaml.safe_dump([{'id': 'taskline', 'config': config}], handle, sort_keys=False, allow_unicode=True)
PY
}
# Every account the route reads is in the environment: from it, or from the
# desktop installation's credential store.
headless_key() {
  for ref in $KEY_REFS; do
    if [ -z "${!ref:-}" ]; then
      KEY="$(python3 -c "import yaml,os;print(yaml.safe_load(open(os.path.expanduser('~/.dsh/.credentials.yaml')))['refs']['$ref'])")"
      export "$ref=$KEY"
    fi
  done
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
