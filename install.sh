#!/bin/sh
# Plant Watering installer for macOS and Linux
#
# Downloads Plant Watering from GitHub (no GitHub account or git needed), downloads Node.js
# from nodejs.org if this computer doesn't have it, adds Plant Watering to your apps and
# starts it. Run it again at any time to update the app: your plants, photos and posts are kept.
#
# Install with one command in Terminal:
#   curl -fsSL https://raw.githubusercontent.com/Eclayeser/Watering-Plants/main/install.sh | bash
#
# Optional settings (environment variables):
#   PLANT_WATERING_DIR           install folder (default: "Plant Watering" in your home folder)
#   PLANT_WATERING_SOURCE        a different download address or a local .tar.gz of the app
#   PLANT_WATERING_NO_START=1    don't start the app at the end
#   PLANT_WATERING_NO_SHORTCUT=1 don't add it to the apps menu / Applications
#   PLANT_WATERING_FORCE_NODE=1  download Node.js even if this computer has it

set -eu

# --- Where the app is published on GitHub. ---
REPO_URL="https://github.com/Eclayeser/Watering-Plants"
BRANCH="main"

main() {
  INSTALL_DIR="${PLANT_WATERING_DIR:-$HOME/Plant Watering}"
  SOURCE="${PLANT_WATERING_SOURCE:-$REPO_URL/archive/refs/heads/$BRANCH.tar.gz}"
  OS=$(uname -s)

  echo ""
  green "  ===  Plant Watering installer  ==="
  case "$OS" in
    Darwin | Linux) ;;
    *) fail "This installer is for macOS and Linux. On Windows, use the PowerShell command from the README." ;;
  esac
  command -v curl >/dev/null 2>&1 || command -v wget >/dev/null 2>&1 || fail "Please install 'curl' first, then run the installer again."
  command -v tar >/dev/null 2>&1 || fail "Please install 'tar' first, then run the installer again."
  command -v gzip >/dev/null 2>&1 || fail "Please install 'gzip' first, then run the installer again."

  # Never write into a folder that holds something other than Plant Watering.
  UPDATING=no
  if [ -f "$INSTALL_DIR/server.js" ]; then
    UPDATING=yes
  elif [ -d "$INSTALL_DIR" ] && [ -n "$(ls -A "$INSTALL_DIR" 2>/dev/null)" ]; then
    fail "The folder $INSTALL_DIR already exists and contains other files. Rename or move it, then run the installer again."
  fi
  mkdir -p "$INSTALL_DIR"
  INSTALL_DIR=$(cd "$INSTALL_DIR" && pwd -P)
  say "Installing into: $INSTALL_DIR"

  # When updating, close the app first if it is running from this folder.
  if [ "$UPDATING" = yes ]; then
    ping=$(fetch http://127.0.0.1:8765/api/ping 2>/dev/null || true)
    case "$ping" in
      *"\"dataDir\":\"$INSTALL_DIR/data\""*)
        say "Closing the running Plant Watering so it can be updated..."
        post_shutdown || true
        sleep 1
        ;;
    esac
  fi

  # 1. The app itself
  if [ "$UPDATING" = yes ]; then step "Step 1 of 3: downloading the latest Plant Watering..."; else step "Step 1 of 3: downloading Plant Watering..."; fi
  TMP=$(mktemp -d 2>/dev/null || mktemp -d -t plantwatering)
  trap 'rm -rf "$TMP"' EXIT
  if [ -f "$SOURCE" ]; then
    cp "$SOURCE" "$TMP/app.tar.gz"
  else
    fetch_to "$SOURCE" "$TMP/app.tar.gz" || fail "The download did not finish. Check that this computer is connected to the internet, then try again."
  fi
  # GitHub answers with a web page instead of the archive when the repository is empty, private or renamed.
  gzip -t "$TMP/app.tar.gz" 2>/dev/null || fail "GitHub did not send the app. The repository may still be empty (nothing pushed yet), private, or renamed: $REPO_URL"
  mkdir "$TMP/app"
  tar -xzf "$TMP/app.tar.gz" -C "$TMP/app"
  TOP=$(find "$TMP/app" -mindepth 1 -maxdepth 1 -type d | head -n 1)
  [ -n "$TOP" ] && [ -f "$TOP/server.js" ] || fail "The download does not contain Plant Watering."

  # Replace the app's own files. The data folder (your plants, photos and posts) and the
  # downloaded Node.js are never touched.
  for entry in "$TOP"/* "$TOP"/.[!.]*; do
    [ -e "$entry" ] || continue
    name=$(basename "$entry")
    case "$name" in data | runtime) continue ;; esac
    rm -rf "${INSTALL_DIR:?}/$name"
    cp -R "$entry" "$INSTALL_DIR/"
  done
  chmod +x "$INSTALL_DIR/start.sh" "$INSTALL_DIR/install.sh" "$INSTALL_DIR/Start Plant Watering.command" "$INSTALL_DIR"/scripts/*.sh 2>/dev/null || true
  say "Done."

  # 2. Node.js, which runs the app
  step "Step 2 of 3: checking for Node.js..."
  bundled="$INSTALL_DIR/runtime/node/bin/node"
  if [ -x "$bundled" ] && "$bundled" --version >/dev/null 2>&1; then
    say "Node.js is already there."
  elif [ -z "${PLANT_WATERING_FORCE_NODE:-}" ] && command -v node >/dev/null 2>&1 \
    && node -e 'process.exit(parseInt(process.versions.node, 10) >= 18 ? 0 : 1)' >/dev/null 2>&1; then
    say "Using the Node.js already installed on this computer (version $(node --version))."
  else
    sh "$INSTALL_DIR/scripts/get-node.sh" "$INSTALL_DIR" || fail "Node.js could not be downloaded."
  fi

  # 3. A way to open it
  if [ -n "${PLANT_WATERING_NO_SHORTCUT:-}" ]; then
    step "Step 3 of 3: adding Plant Watering to your apps... skipped."
  elif [ "$OS" = Darwin ]; then
    step "Step 3 of 3: adding Plant Watering to your Applications..."
    make_mac_app
  else
    step "Step 3 of 3: adding Plant Watering to your apps menu..."
    make_linux_launcher
  fi

  echo ""
  green "  All done!"
  say "Plant Watering is installed in: $INSTALL_DIR"
  if [ "$OS" = Darwin ]; then
    say "From now on, open it from Launchpad, or press Cmd+Space and type Plant Watering."
  else
    say "From now on, open it from your apps menu (search for Plant Watering)."
  fi
  say "To update later, run this installer again. Your plants and photos are kept."
  echo ""

  if [ -z "${PLANT_WATERING_NO_START:-}" ]; then
    if [ "$OS" = Darwin ] && [ -d "$MAC_APP" ]; then
      say "Starting Plant Watering now. Keep its Terminal window open while you use it."
      open "$MAC_APP"
    else
      say "Starting Plant Watering in this window. Keep it open while you use the app; Ctrl+C stops it."
      rm -rf "$TMP"
      trap - EXIT
      exec /bin/sh "$INSTALL_DIR/start.sh"
    fi
  fi
}

MAC_APP="$HOME/Applications/Plant Watering.app"

make_mac_app() {
  # A small app bundle that opens the start script in Terminal, with the plant icon.
  rm -rf "$MAC_APP"
  mkdir -p "$MAC_APP/Contents/MacOS" "$MAC_APP/Contents/Resources"
  cp "$INSTALL_DIR/assets/plant-watering.icns" "$MAC_APP/Contents/Resources/plant-watering.icns"
  cat >"$MAC_APP/Contents/Info.plist" <<'PLIST'
<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>CFBundleName</key>
  <string>Plant Watering</string>
  <key>CFBundleDisplayName</key>
  <string>Plant Watering</string>
  <key>CFBundleIdentifier</key>
  <string>local.plant-watering.launcher</string>
  <key>CFBundleVersion</key>
  <string>1.0</string>
  <key>CFBundleShortVersionString</key>
  <string>1.0</string>
  <key>CFBundlePackageType</key>
  <string>APPL</string>
  <key>CFBundleExecutable</key>
  <string>plant-watering</string>
  <key>CFBundleIconFile</key>
  <string>plant-watering</string>
  <key>LSMinimumSystemVersion</key>
  <string>10.13</string>
</dict>
</plist>
PLIST
  quoted=$(printf '%s' "$INSTALL_DIR/Start Plant Watering.command" | sed "s/'/'\\\\''/g")
  cat >"$MAC_APP/Contents/MacOS/plant-watering" <<EOF
#!/bin/sh
# Opens Plant Watering in a Terminal window. Close that window to stop the app.
exec open '$quoted'
EOF
  chmod +x "$MAC_APP/Contents/MacOS/plant-watering"
  touch "$MAC_APP"
  say "Done. Plant Watering is now in your Applications folder (in your home folder)."
}

make_linux_launcher() {
  # An entry in the apps menu, plus an icon on the desktop if there is one.
  apps="${XDG_DATA_HOME:-$HOME/.local/share}/applications"
  mkdir -p "$apps"
  entry="$apps/plant-watering.desktop"
  exec_path=$(printf '%s' "$INSTALL_DIR/start.sh" | sed -e 's/[\\"`$]/\\\\&/g' -e 's/%/%%/g')
  cat >"$entry" <<EOF
[Desktop Entry]
Type=Application
Version=1.0
Name=Plant Watering
Comment=See which plants need water, when and how much
Exec=sh "$exec_path"
Path=$INSTALL_DIR
Icon=$INSTALL_DIR/assets/plant-watering.png
Terminal=true
Categories=Utility;
StartupNotify=false
EOF
  chmod +x "$entry"
  if command -v update-desktop-database >/dev/null 2>&1; then update-desktop-database "$apps" >/dev/null 2>&1 || true; fi

  desktop=$(xdg-user-dir DESKTOP 2>/dev/null || true)
  [ -n "$desktop" ] || desktop="$HOME/Desktop"
  if [ -d "$desktop" ] && [ "$desktop" != "$HOME" ]; then
    cp "$entry" "$desktop/plant-watering.desktop"
    chmod +x "$desktop/plant-watering.desktop"
    # Lets GNOME start it without first asking to "Allow Launching".
    if command -v gio >/dev/null 2>&1; then gio set "$desktop/plant-watering.desktop" metadata::trusted true >/dev/null 2>&1 || true; fi
    say "Done. There is also a Plant Watering icon on your desktop."
  else
    say "Done."
  fi
}

fetch() {
  if command -v curl >/dev/null 2>&1; then curl -fsSL "$1"; else wget -qO- "$1"; fi
}
fetch_to() {
  if command -v curl >/dev/null 2>&1; then curl -fsSL -o "$2" "$1"; else wget -qO "$2" "$1"; fi
}
post_shutdown() {
  if command -v curl >/dev/null 2>&1; then
    curl -fsS -X POST -H 'X-Plant-Watering: shutdown' http://127.0.0.1:8765/api/shutdown >/dev/null 2>&1
  else
    wget -qO- --method=POST --header='X-Plant-Watering: shutdown' http://127.0.0.1:8765/api/shutdown >/dev/null 2>&1
  fi
}

if [ -t 1 ]; then GREEN=$(printf '\033[32m'); RED=$(printf '\033[31m'); RESET=$(printf '\033[0m'); else GREEN=''; RED=''; RESET=''; fi
say() { printf '  %s\n' "$1"; }
green() { printf '%s%s%s\n' "$GREEN" "$1" "$RESET"; }
step() { echo ""; green "  $1"; }
fail() {
  echo ""
  printf '%s  Sorry, the installation did not finish:%s\n' "$RED" "$RESET"
  printf '%s  %s%s\n' "$RED" "$1" "$RESET"
  echo ""
  exit 1
}

main "$@"
