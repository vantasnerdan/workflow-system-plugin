#!/bin/sh
set -eu

repo_root=$(CDPATH= cd -- "$(dirname -- "$0")/../.." && pwd)
if ! command -v codex >/dev/null 2>&1; then
  printf '%s\n' 'Install the Codex CLI before installing the Workflow Agent plugin.' >&2
  exit 1
fi
if ! node -e 'const [major, minor] = process.versions.node.split(".").map(Number);
  if (major < 20 || (major === 20 && minor < 3)) process.exit(1)' >/dev/null 2>&1; then
  printf '%s\n' 'Put Node.js 20.3 or later on your PATH before installing the Workflow Agent plugin.' >&2
  exit 1
fi

codex plugin marketplace add "$repo_root"
codex plugin add workflow-agent@workflow-site-codex
