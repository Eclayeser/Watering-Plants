#!/bin/sh
# Starts Plant Watering on macOS and Linux. Keep this window open while you use the app;
# close it (or press Ctrl+C) to stop.

cd "$(dirname "$0")" || exit 1

pause_on_error() {
  # Keep a window that was opened from the app menu visible, so the message can be read.
  if [ -t 0 ]; then
    printf '  Press Enter to close this window. '
    read -r _
  fi
}

# Use the Node.js that the installer put in this folder, else one installed on this computer,
# else download it from nodejs.org (once).
NODE=./runtime/node/bin/node
if [ ! -x "$NODE" ] || ! "$NODE" --version >/dev/null 2>&1; then
  if command -v node >/dev/null 2>&1 && node -e 'process.exit(parseInt(process.versions.node, 10) >= 18 ? 0 : 1)' >/dev/null 2>&1; then
    NODE=node
  else
    echo ""
    echo "  Plant Watering needs Node.js to run. Downloading it now (only needed once)."
    echo ""
    if ! sh ./scripts/get-node.sh "$(pwd)"; then
      echo ""
      echo "  Plant Watering cannot start without Node.js. Please try again when you are online."
      echo ""
      pause_on_error
      exit 1
    fi
    NODE=./runtime/node/bin/node
  fi
fi

"$NODE" server.js "$@"
status=$?
if [ "$status" -ne 0 ]; then
  echo ""
  echo "  Plant Watering could not start. The message above says why."
  echo ""
  pause_on_error
fi
exit "$status"
