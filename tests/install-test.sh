#!/bin/sh
# End-to-end test of install.sh on macOS or Linux, the way a user would run it:
# fresh install (Node.js downloaded from nodejs.org), start, save a pot, update while the app
# is running, start again, and the start script fetching Node.js by itself.
# Runs in GitHub Actions and can be run by hand: sh tests/install-test.sh
# Everything happens in a temporary folder; the real home folder is not touched.
set -eu

SRC=$(cd "$(dirname "$0")/.." && pwd)
WORK=$(mktemp -d 2>/dev/null || mktemp -d -t pwtest)
WORK=$(cd "$WORK" && pwd -P)
export HOME="$WORK/home" # launchers are created here instead of in the real home folder
mkdir -p "$HOME/Desktop"
DIR="$HOME/Plant Watering" # a space in the path, on purpose
URL="http://127.0.0.1:8765"
OS=$(uname -s)
passed=0
failed=0
SERVER_PID=""

ok() { passed=$((passed + 1)); echo "PASS  $1"; }
bad() { failed=$((failed + 1)); echo "FAIL  $1"; }
cleanup() {
  if [ -n "$SERVER_PID" ]; then kill "$SERVER_PID" 2>/dev/null || true; fi
  rm -rf "$WORK"
}
trap cleanup EXIT
sha() { if command -v sha256sum >/dev/null 2>&1; then sha256sum "$1" | awk '{print $1}'; else shasum -a 256 "$1" | awk '{print $1}'; fi; }
up() { curl -fsS "$URL/api/ping" >/dev/null 2>&1; }
wait_up() {
  i=0
  while [ "$i" -lt "${1:-60}" ]; do up && return 0; sleep 1; i=$((i + 1)); done
  return 1
}
wait_down() {
  i=0
  while [ "$i" -lt 20 ]; do up || return 0; sleep 1; i=$((i + 1)); done
  return 1
}
code() { curl -s -o /dev/null -w '%{http_code}' "$@"; }
start_app() {
  sh "$DIR/start.sh" --no-open >>"$WORK/server.log" 2>&1 &
  SERVER_PID=$!
}

# Package the app the way GitHub does: one top folder inside a .tar.gz
mkdir -p "$WORK/stage/Watering-Plants-main"
for e in "$SRC"/* "$SRC"/.[!.]*; do
  [ -e "$e" ] || continue
  case "$(basename "$e")" in .git | data | runtime | example | node_modules) continue ;; esac
  cp -R "$e" "$WORK/stage/Watering-Plants-main/"
done
(cd "$WORK/stage" && tar -czf "$WORK/app.tar.gz" Watering-Plants-main)

export PLANT_WATERING_SOURCE="$WORK/app.tar.gz"
export PLANT_WATERING_DIR="$DIR"
export PLANT_WATERING_NO_START=1
export PLANT_WATERING_FORCE_NODE=1

echo "=== Fresh install (piped into bash, like curl | bash) ==="
if bash <"$SRC/install.sh"; then ok "installer finished"; else bad "installer finished"; fi
if [ -f "$DIR/server.js" ]; then ok "app files installed"; else bad "app files installed"; fi
if "$DIR/runtime/node/bin/node" --version >/dev/null 2>&1; then ok "Node.js downloaded from nodejs.org and runs ($("$DIR/runtime/node/bin/node" --version))"; else bad "Node.js downloaded from nodejs.org and runs"; fi
if [ -x "$DIR/start.sh" ] && [ -x "$DIR/Start Plant Watering.command" ]; then ok "start scripts are executable"; else bad "start scripts are executable"; fi

if [ "$OS" = Darwin ]; then
  APP="$HOME/Applications/Plant Watering.app"
  if plutil -lint "$APP/Contents/Info.plist" >/dev/null; then ok "Mac app: Info.plist is valid"; else bad "Mac app: Info.plist is valid"; fi
  if [ -x "$APP/Contents/MacOS/plant-watering" ]; then ok "Mac app: launcher is executable"; else bad "Mac app: launcher is executable"; fi
  if sips -g pixelWidth "$APP/Contents/Resources/plant-watering.icns" >/dev/null 2>&1; then ok "Mac app: icon is readable"; else bad "Mac app: icon is readable"; fi
else
  ENTRY="$HOME/.local/share/applications/plant-watering.desktop"
  if [ -f "$ENTRY" ]; then ok "Linux: apps menu entry created"; else bad "Linux: apps menu entry created"; fi
  if [ -f "$HOME/Desktop/plant-watering.desktop" ]; then ok "Linux: desktop icon created"; else bad "Linux: desktop icon created"; fi
  if command -v desktop-file-validate >/dev/null 2>&1; then
    if desktop-file-validate "$ENTRY"; then ok "Linux: menu entry is valid"; else bad "Linux: menu entry is valid"; fi
  fi
fi

echo "=== Start ==="
start_app
if wait_up 30; then ok "app starts"; else bad "app starts"; cat "$WORK/server.log"; fi
case "$(curl -fsS "$URL/api/ping")" in
  *"\"dataDir\":\"$DIR/data\""*) ok "data is kept in the install folder" ;;
  *) bad "data is kept in the install folder" ;;
esac
if [ "$(code -X POST "$URL/api/shutdown")" = 403 ]; then ok "shutdown refused without the installer's header"; else bad "shutdown refused without the installer's header"; fi
if [ "$(code -H 'Host: evil.example:8765' "$URL/api/ping")" = 403 ]; then ok "requests for other host names refused"; else bad "requests for other host names refused"; fi
if [ "$(code -X POST -H 'Content-Type: text/plain' -d '{}' "$URL/api/plants")" = 415 ]; then ok "non-JSON requests refused"; else bad "non-JSON requests refused"; fi
curl -fsS -X POST -H 'Content-Type: application/json' \
  -d '{"name":"Test pot","intervalDays":3,"amountMl":200,"lastWatered":"2026-01-01","notes":"must survive the update","photo":null}' \
  "$URL/api/plants" >/dev/null
before=$(sha "$DIR/data/plants-data.json")

echo "=== Update while the app is running ==="
if bash <"$SRC/install.sh" >"$WORK/update.log" 2>&1; then ok "update finished"; else bad "update finished"; cat "$WORK/update.log"; fi
if wait_down; then ok "update closed the running app"; else bad "update closed the running app"; fi
if grep -q "already there" "$WORK/update.log"; then ok "update kept the downloaded Node.js"; else bad "update kept the downloaded Node.js"; fi
if [ "$(sha "$DIR/data/plants-data.json")" = "$before" ]; then ok "update left the data untouched"; else bad "update left the data untouched"; fi

echo "=== Start again ==="
start_app
if wait_up 30; then ok "app starts after the update"; else bad "app starts after the update"; fi
case "$(curl -fsS "$URL/api/plants")" in
  *'"Test pot"'*) ok "saved pot still there" ;;
  *) bad "saved pot still there" ;;
esac
curl -fsS -X POST -H 'X-Plant-Watering: shutdown' "$URL/api/shutdown" >/dev/null
if wait_down; then ok "app closes when asked by the installer"; else bad "app closes when asked by the installer"; fi

echo "=== Start script fetches Node.js when it is missing ==="
SYSTEM_PATH="/usr/bin:/bin:/usr/sbin:/sbin"
if PATH="$SYSTEM_PATH" command -v node >/dev/null 2>&1; then
  echo "SKIP  Node.js is installed in a system folder here, so it cannot be hidden"
else
  rm -rf "$DIR/runtime"
  PATH="$SYSTEM_PATH" sh "$DIR/start.sh" --no-open >>"$WORK/server.log" 2>&1 &
  SERVER_PID=$!
  if wait_up 180; then ok "start script downloaded Node.js and started the app"; else bad "start script downloaded Node.js and started the app"; cat "$WORK/server.log"; fi
  curl -fsS -X POST -H 'X-Plant-Watering: shutdown' "$URL/api/shutdown" >/dev/null 2>&1 || true
  wait_down || true
fi

echo ""
echo "$passed passed, $failed failed"
[ "$failed" -eq 0 ]
