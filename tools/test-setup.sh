#!/bin/sh
# Test the committed revision without developer tools, settings or credentials.
set -eu
cd "$(dirname "$0")/.."
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
mkdir "$tmp/home" "$tmp/clean checkout"
git archive HEAD | tar -xf - -C "$tmp/clean checkout"
cd "$tmp/clean checkout"

env -i HOME="$tmp/home" PATH=/usr/bin:/bin sh -eu <<'CHECK'
git init -q
mkdir -p .git/hooks
VP_GIT_HOOKS=0 ./setup
test -z "$(git config core.hooksPath || true)"

# Existing executable hooks must stay active.
printf '#!/bin/sh\nexit 1\n' > .git/hooks/pre-commit
chmod +x .git/hooks/pre-commit
./setup
test -z "$(git config core.hooksPath || true)"
chmod -x .git/hooks/pre-commit

# Repeating setup before activation must reuse the local installation.
mkdir "$HOME/bin"
printf '#!/bin/sh\nexit 1\n' > "$HOME/bin/curl"
chmod +x "$HOME/bin/curl"
PATH="$HOME/bin:$PATH" ./setup

(
  . ./.vite-plus/env
  vp exec tsc
  vp run verify
  vp install --frozen-lockfile --offline
)

# Hooks must work even before the shell activates the checkout-local CLI.
git config user.name "Setup test"
git config user.email "setup@example.invalid"
git commit -qm 'test: initialize checkout' --allow-empty

# Only the staged portion should be formatted and committed.
file=tools/example.ts
printf 'export const staged=1\n\n// end\n' > "$file"
git add "$file"
printf 'export const unstaged=2\n' >> "$file"
git commit -qm 'wip: save progress'
git show "HEAD:$file" > "$HOME/committed"
printf 'export const staged = 1;\n\n// end\n' | cmp - "$HOME/committed"
test "$(tail -1 "$file")" = 'export const unstaged=2'

. ./.vite-plus/env
expect_rejection() {
  rule=$1
  shift
  if "$@" > "$HOME/diagnostic" 2>&1 || ! grep -q "$rule" "$HOME/diagnostic"; then
    cat "$HOME/diagnostic" >&2
    echo "Expected $rule from $*" >&2
    exit 1
  fi
}

# A lint error must block the commit and preserve the original index.
printf 'export const unsafe:any=1\n' > "$file"
git add "$file"
before=$(git write-tree)
expect_rejection no-explicit-any git hook run pre-commit
test "$before" = "$(git write-tree)"
git diff --exit-code

for message in 'fixup! feat: add hooks' 'squash! fix: test' 'wip: save progress'; do
  printf '%s\n' "$message" > "$HOME/message"
  git hook run commit-msg -- "$HOME/message"
  expect_rejection 'type-' vp exec commitlint < "$HOME/message"
done
printf 'chore(deps): update GitHub Actions\n' | vp exec commitlint
printf 'missing type\n' > "$HOME/message"
expect_rejection type-empty git hook run commit-msg -- "$HOME/message"

for profile in .profile .zshenv .zshrc .bash_profile .bashrc; do
  if [ -e "$HOME/$profile" ]; then
    echo "Setup modified $HOME/$profile" >&2
    exit 1
  fi
done
CHECK
