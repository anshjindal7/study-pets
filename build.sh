#!/bin/bash
# Builds build/StudyPup.app from mac/main.swift and the web/ dog files.
set -euo pipefail
cd "$(dirname "$0")"

# The Command Line Tools work even when the Xcode license hasn't been accepted.
if [ -z "${DEVELOPER_DIR:-}" ] && [ -d /Library/Developer/CommandLineTools ]; then
  export DEVELOPER_DIR=/Library/Developer/CommandLineTools
fi

APP=build/StudyPup.app
rm -rf "$APP"
mkdir -p "$APP/Contents/MacOS" "$APP/Contents/Resources/web"

swiftc -swift-version 5 -O mac/main.swift -o "$APP/Contents/MacOS/StudyPup" -framework AppKit -framework WebKit
cp mac/Info.plist "$APP/Contents/Info.plist"
cp web/pixel-dogs.js web/scene.js web/app.html "$APP/Contents/Resources/web/"
codesign --force --sign - "$APP" >/dev/null 2>&1 || true

echo "Built $APP"

# A running copy keeps the old code; `open` would only bring it forward.
if pgrep -x StudyPup >/dev/null; then
  echo "Restarting the running StudyPup…"
  pkill -x StudyPup || true
  sleep 1
  open "$APP"
fi
