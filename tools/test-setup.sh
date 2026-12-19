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
./setup
# Repeating setup before activation must reuse the local installation.
mkdir "$HOME/bin"
printf '#!/bin/sh\nexit 1\n' > "$HOME/bin/curl"
chmod +x "$HOME/bin/curl"
PATH="$HOME/bin:$PATH" ./setup

. ./.vite-plus/env
vp exec tsc
vp run verify
vp install --frozen-lockfile --offline

for profile in .profile .zshenv .zshrc .bash_profile .bashrc; do
  if [ -e "$HOME/$profile" ]; then
    echo "Setup modified $HOME/$profile" >&2
    exit 1
  fi
done
CHECK
