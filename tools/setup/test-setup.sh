#!/bin/sh
# Exercise the committed revision without developer tools, settings or credentials.
set -eu
cd "$(dirname "$0")/../.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/home" "$tmp/clean checkout"
git archive HEAD | tar -xf - -C "$tmp/clean checkout"
cd "$tmp/clean checkout"

env -i HOME="$tmp/home" PATH=/usr/bin:/bin sh -eu <<'CHECK'
check_installation() {
  VP_GIT_HOOKS=0 ./setup
  test -z "$(git config core.hooksPath || true)"

  # Preserve executable hooks in Git's default directory.
  mkdir -p .git/hooks
  printf '#!/bin/sh\nexit 1\n' > .git/hooks/pre-commit
  chmod +x .git/hooks/pre-commit
  ./setup
  test -z "$(git config core.hooksPath || true)"

  # Reuse the local CLI without downloading it again.
  chmod -x .git/hooks/pre-commit
  mkdir "$HOME/bin"
  printf '#!/bin/sh\nexit 1\n' > "$HOME/bin/curl"
  chmod +x "$HOME/bin/curl"
  PATH="$HOME/bin:$PATH" ./setup
  for profile in .profile .zshenv .zshrc .bash_profile .bashrc; do
    test ! -e "$HOME/$profile" || { echo "Setup modified $profile" >&2; exit 1; }
  done
}

# Limit activation to a subshell so Git sees a fresh shell.
check_workspace() (
  . ./.vite-plus/env
  vp exec tsc
  vp run verify
  vp install --frozen-lockfile --offline
)

check_commit_message() {
  git commit -qm 'test: initialize checkout' --allow-empty
  if git commit -qm 'missing type' --allow-empty > "$HOME/log" 2>&1 ||
     ! grep -q type-empty "$HOME/log"; then
    cat "$HOME/log" >&2
    echo "Expected commit-msg to reject an untyped commit" >&2
    exit 1
  fi
}

check_partial_commit() {
  printf 'export const staged=1\n\n// end\n' > "$file"
  git add "$file"
  printf 'export const unstaged=2\n' >> "$file"
  git commit -qm 'wip: save progress'
  git show "HEAD:$file" > "$HOME/committed"
  printf 'export const staged = 1;\n\n// end\n' | cmp - "$HOME/committed"
  test "$(tail -1 "$file")" = 'export const unstaged=2'
}

check_lint_rollback() {
  printf 'export const unsafe:any=1\n' > "$file"
  git add "$file"
  before=$(git write-tree)
  if git hook run pre-commit > "$HOME/log" 2>&1 ||
     ! grep -q no-explicit-any "$HOME/log"; then
    cat "$HOME/log" >&2
    echo "Expected pre-commit to reject explicit any" >&2
    exit 1
  fi
  test "$before" = "$(git write-tree)"
  git diff --exit-code
}

git init -q
git config user.name "Setup test"
git config user.email "setup@example.invalid"
file=tools/example.ts
check_installation
check_workspace
check_commit_message
check_partial_commit
check_lint_rollback
CHECK
