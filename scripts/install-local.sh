#!/usr/bin/env bash
# Install this checkout into a DSH profile WITHOUT pnpm and WITHOUT the dsh CLI.
# Usage: scripts/install-local.sh [profile] [DSH_HOME]
set -euo pipefail
PROFILE="${1:-desktop}"
DSH_HOME="${2:-${DSH_HOME:-$HOME/.dsh}}"
PROFILE_DIR="$DSH_HOME/profiles/$PROFILE"
[ -d "$PROFILE_DIR" ] || { echo "profile not found: $PROFILE_DIR" >&2; exit 1; }
ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PACKAGES="dsh-taskline dsh-taskline-core dsh-taskline-engine dsh-taskline-ui"

# Why no package manager: `pnpm add file:…` resolves the profile's whole dependency
# graph before it copies anything, and on a large profile that resolution can hang
# for hours (seen twice on the desktop profile: no network, no child process). The
# four packages are plain files; what they import comes from the profile itself.
for name in $PACKAGES; do
  [ -f "$ROOT/packages/$name/package.json" ] || { echo "missing package at $ROOT/packages/$name" >&2; exit 1; }
done
# core imports zod and schemastery itself (its @deepseek-ai/* peers DSH resolves in
# memory). Without them the plugin could not load, so say so instead of installing.
for dep in zod @deepseek-ai/schemastery; do
  [ -e "$PROFILE_DIR/node_modules/$dep/package.json" ] || {
    echo "$PROFILE_DIR/node_modules/$dep is missing, so the plugin could not load." >&2
    echo "Install its dependencies once with: dsh plugin --profile $PROFILE add file:$ROOT/packages/dsh-taskline" >&2
    exit 1
  }
done

# The UI client is a build product (its exports point at client/lib/client.js). A
# checkout that never ran build:client ships a 404 to the client, so the dock,
# panel and tool cards silently do not mount — and the --delete above would also
# wipe a previously built copy. Build it here so every install carries one.
CLIENT_BUNDLE="$ROOT/packages/dsh-taskline-ui/client/lib/client.js"
if [ ! -f "$CLIENT_BUNDLE" ] || [ -n "$(find "$ROOT/packages/dsh-taskline-ui/src/client" -newer "$CLIENT_BUNDLE" -print -quit 2>/dev/null)" ]; then
  node "$ROOT/scripts/build-client.mjs"
fi

for name in $PACKAGES; do
  target="$PROFILE_DIR/node_modules/$name"
  # A pnpm layout may hold the copy behind a link into its store: replace the link,
  # or rsync would write through it into the store.
  if [ -L "$target" ]; then rm "$target"; fi
  mkdir -p "$target"
  # --delete keeps the copy equal to the checkout; a node_modules inside is left alone.
  rsync -a --delete --exclude node_modules "$ROOT/packages/$name/" "$target/"
done

node - "$PROFILE_DIR/package.json" "$ROOT/packages/dsh-taskline" <<'NODE'
const fs = require('fs')
const file = process.argv[2]
const data = JSON.parse(fs.readFileSync(file, 'utf8'))
data.dsh ??= {}
data.dsh.profile ??= {}
data.dsh.profile.bundles ??= []
if (!data.dsh.profile.bundles.includes('dsh-taskline')) data.dsh.profile.bundles.push('dsh-taskline')
// The dependency keeps a later pnpm install from pruning the copied directory. An
// existing entry is left as it is, so the profile's lockfile is not invalidated.
data.dependencies ??= {}
if (data.dependencies['dsh-taskline'] === undefined) data.dependencies['dsh-taskline'] = `file:${process.argv[3]}`
fs.writeFileSync(file, JSON.stringify(data, null, 2) + '\n')
NODE

# The installed copy is the checkout, file for file.
for name in $PACKAGES; do
  if ! diff -rq -x node_modules "$ROOT/packages/$name" "$PROFILE_DIR/node_modules/$name" >/dev/null; then
    echo "installed copy differs from the checkout: $name" >&2
    exit 1
  fi
done
echo "installed dsh-taskline into $PROFILE_DIR without pnpm or the dsh CLI"
