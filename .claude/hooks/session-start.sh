#!/usr/bin/env bash
# Set up the fresh checkout that a Claude Code cloud session starts with.
set -euo pipefail
[[ ${CLAUDE_CODE_REMOTE:-} == true ]] || exit 0
cd "$CLAUDE_PROJECT_DIR"

# Claude reads this hook's output, so report only failures.
if ! log=$(./setup 2>&1); then
  printf 'Setup failed. Fix the cause and run ./setup again.\n%s\n' "$(tail -n 20 <<<"$log")"
  exit 0
fi

# Put the local Vite+ and Node.js on the PATH of Claude's commands.
if [[ -f .vite-plus/env ]]; then
  printf 'source %q\n' "$PWD/.vite-plus/env" >>"$CLAUDE_ENV_FILE"
fi
