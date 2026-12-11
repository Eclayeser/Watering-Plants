#!/bin/sh
# Downloads the current LTS version of Node.js from nodejs.org into <app folder>/runtime/node
# (macOS and Linux). Needs no administrator rights and installs nothing system-wide:
# deleting the folder removes it.
set -eu

APP_DIR="${1:-$(cd "$(dirname "$0")/.." && pwd)}"

fail() {
  echo "" >&2
  echo "  Node.js could not be downloaded: $1" >&2
  echo "  Check that this computer is connected to the internet, then try again." >&2
  exit 1
}
fetch() {
  if command -v curl >/dev/null 2>&1; then curl -fsSL "$1"; else wget -qO- "$1"; fi
}
fetch_to() {
  if command -v curl >/dev/null 2>&1; then curl -fsSL -o "$2" "$1"; else wget -qO "$2" "$1"; fi
}

command -v curl >/dev/null 2>&1 || command -v wget >/dev/null 2>&1 || fail "neither curl nor wget is installed"
command -v tar >/dev/null 2>&1 || fail "the 'tar' program is not installed"

case "$(uname -s)" in
  Darwin) os=darwin ;;
  Linux) os=linux ;;
  *) fail "this kind of system ($(uname -s)) is not supported" ;;
esac
arch=$(uname -m)
# A Terminal running under Rosetta reports x86_64 on Apple silicon: use the native version.
if [ "$os" = darwin ] && [ "$(sysctl -n sysctl.proc_translated 2>/dev/null || echo 0)" = 1 ]; then arch=arm64; fi
case "$arch" in
  x86_64 | amd64) arch=x64 ;;
  arm64 | aarch64) arch=arm64 ;;
  armv7l) arch=armv7l ;;
  *) fail "nodejs.org has no Node.js for this kind of computer ($arch)" ;;
esac
if [ "$os" = darwin ]; then key="osx-$arch-tar"; else key="linux-$arch"; fi

# index.tab lists every release, newest first; column 3 = files, column 10 = LTS name or "-".
# Take the newest release of the three newest LTS lines that have a build for this computer.
index=$(fetch https://nodejs.org/dist/index.tab) || fail "nodejs.org could not be reached"
versions=$(printf '%s\n' "$index" | awk -v key="$key" '
  BEGIN { FS = "\t" }
  NR > 1 && $10 != "-" && index("," $3 ",", "," key ",") {
    split($1, v, ".")
    if (!(v[1] in seen)) { seen[v[1]] = 1; print $1; if (++n == 3) exit }
  }')
[ -n "$versions" ] || fail "nodejs.org lists no LTS version for this computer ($key)"

runtime="$APP_DIR/runtime"
staging="$runtime/download"
trap 'rm -rf "$staging"' EXIT

# Some Linux systems lack a library that the newest Node.js needs (for example libatomic on
# minimal installs). Rather than asking for administrator rights to add it, fall back to the
# previous LTS line, which is still supported and runs fine for this app.
for version in $versions; do
  name="node-$version-$os-$arch"
  base="https://nodejs.org/dist/$version"
  rm -rf "$staging"
  mkdir -p "$staging"

  echo "  Downloading Node.js $version from nodejs.org (about 30-50 MB, only needed once)..."
  fetch_to "$base/$name.tar.gz" "$staging/$name.tar.gz" || fail "the download did not finish"

  # Compare the download with the checksum list published by nodejs.org.
  expected=$(fetch "$base/SHASUMS256.txt" | awk -v file="$name.tar.gz" '$2 == file { print $1; exit }') || expected=""
  if command -v sha256sum >/dev/null 2>&1; then
    actual=$(sha256sum "$staging/$name.tar.gz" | awk '{ print $1 }')
  else
    actual=$(shasum -a 256 "$staging/$name.tar.gz" | awk '{ print $1 }')
  fi
  if [ -z "$expected" ] || [ "$expected" != "$actual" ]; then
    fail "the download is damaged (its checksum does not match)"
  fi

  echo "  Unpacking Node.js..."
  tar -xzf "$staging/$name.tar.gz" -C "$staging"
  if "$staging/$name/bin/node" --version >/dev/null 2>&1; then
    rm -rf "$runtime/node"
    mv "$staging/$name" "$runtime/node"
    echo "  Node.js $("$runtime/node/bin/node" --version) is ready."
    exit 0
  fi
  echo "  Node.js $version does not run on this system; trying the previous long-term version instead."
done

fail "no Node.js from nodejs.org runs on this system. Install Node.js 18 or newer with your system's package manager instead"
