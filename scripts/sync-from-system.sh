#!/usr/bin/env bash
# Copies the plugin parts of the workflow system's repository into this repository:
#   scripts/sync-from-system.sh <path to the workflow system checkout> [git ref, default main] [--force]
#
# Copied (the workflow system's repository is the only place these are edited):
#   plugins/                            every harness folder (claude-code, codex, grokbot, ...) and the shared server in plugins/mcp
#   .agents/plugins/marketplace.json    the Codex marketplace
#   .cursor-plugin/marketplace.json     the Cursor (Grok Bot) marketplace
#   packages/client, docs/agent-interface.md, and a fresh packages/client/openapi.json
# Not copied: the tests that need the whole system (plugins/mcp/test/live-site*).
# Kept from here: .claude-plugin/marketplace.json (Claude Code reads it when this repository is added as a
# marketplace), packages/client/codegen/generate.ts (its openapi.json fallback) and packages/client/openapi.json
# when the checkout cannot write a fresh one.
#
# Guard: scripts/synced-from holds the commit of the last sync. Before copying, the committed copies here are
# compared with that commit; if a copied file was changed here since, the script lists it and stops. Carry the
# change into the workflow system's repository first (then sync), or pass --force to drop it.
#
# Afterwards: pnpm install && pnpm bundle && pnpm run docs && pnpm check && pnpm test, then review `git diff`.
set -euo pipefail
src=${1:?give the path to the workflow system checkout}
ref=${2:-main}
force=${3:-}
here=$(cd "$(dirname "$0")/.." && pwd)
stamp="$here/scripts/synced-from"
dirs=(plugins packages/client .agents/plugins .cursor-plugin)
files=(docs/agent-interface.md)
kept=(packages/client/codegen/generate.ts packages/client/openapi.json)
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT

# extract <repo> <commit> <dir>: the copied paths at a commit, without the live-site tests and the kept files.
extract() {
  mkdir -p "$3"
  git -C "$1" archive "$2" "${dirs[@]}" "${files[@]}" | tar -x -C "$3"
  rm -f "$3"/plugins/mcp/test/live-site.db.test.ts "$3"/plugins/mcp/test/live-site.ts
  for k in "${kept[@]}"; do rm -f "$3/$k"; done
}

if [ -f "$stamp" ] && [ "$force" != "--force" ]; then
  if ! git -C "$here" diff --quiet HEAD -- "${dirs[@]}" "${files[@]}"; then
    echo "Uncommitted changes in copied paths here; commit or discard them first." >&2
    exit 1
  fi
  last=$(cat "$stamp")
  extract "$src" "$last" "$tmp/last"
  extract "$here" HEAD "$tmp/here"
  # The built servers are left out: `pnpm bundle` rebuilds them here, and the tests check they match the source.
  if ! diff -rq -x wf-agent.mjs "$tmp/last" "$tmp/here" >"$tmp/changed"; then
    echo "These copied files were changed here since the last sync ($last):" >&2
    sed "s#$tmp/last/##; s#$tmp/here/##" "$tmp/changed" >&2
    echo "Carry the changes into the workflow system's repository and sync again, or pass --force to drop them." >&2
    exit 1
  fi
  if ! git -C "$src" diff --quiet "$last" "$ref" -- packages/client/codegen/generate.ts; then
    echo "note: packages/client/codegen/generate.ts changed in the source since $last; the copy here is kept. Merge that change by hand." >&2
  fi
fi

extract "$src" "$ref" "$tmp/new"
mkdir -p "$tmp/keep"
for k in "${kept[@]}"; do
  if [ -f "$here/$k" ]; then mkdir -p "$tmp/keep/$(dirname "$k")" && cp -a "$here/$k" "$tmp/keep/$k"; fi
done
for d in "${dirs[@]}"; do
  rm -rf "${here:?}/$d"
  mkdir -p "$here/$d"
  cp -a "$tmp/new/$d/." "$here/$d/"
done
for f in "${files[@]}"; do
  mkdir -p "$here/$(dirname "$f")"
  cp "$tmp/new/$f" "$here/$f"
done
cp -a "$tmp/keep/." "$here/"
if [ -f "$src/packages/contract/src/openapi.ts" ]; then
  echo "Writing packages/client/openapi.json from the checkout's working tree (make sure it is on $ref)." >&2
  (cd "$src/packages/contract" && node src/openapi.ts) >"$here/packages/client/openapi.json"
fi
git -C "$src" rev-parse "$ref^{commit}" >"$stamp"
echo "Synced from $src at $ref ($(cat "$stamp")). Now: pnpm install && pnpm bundle && pnpm run docs && pnpm check && pnpm test" >&2
