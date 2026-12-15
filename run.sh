#!/usr/bin/env bash
# Serve this directory on a free local port and open it in a dedicated Chrome
# instance. Closing that Chrome window (or Ctrl+C) stops the server.

set -euo pipefail

# Serve the project no matter where the script is called from.
cd "$(dirname "$0")"

# Separate profile so the flags below apply even while the everyday Chrome is
# running. Don't browse the web in this instance: its GPU sandbox is off.
PROFILE_DIR=/tmp/chrome-webgpu

LOG_FILE=$(mktemp)
SERVER_PID=
trap '[[ -n "$SERVER_PID" ]] && kill "$SERVER_PID" 2>/dev/null; rm -f "$LOG_FILE"' EXIT

# Port 0 lets the OS pick a free port; binding to 127.0.0.1 keeps the server
# off the local network.
python3 -u -m http.server 0 --bind 127.0.0.1 > "$LOG_FILE" 2>&1 &
SERVER_PID=$!

until grep -q "Serving HTTP" "$LOG_FILE"; do
    if ! kill -0 "$SERVER_PID" 2>/dev/null; then
        echo "Server failed to start:" >&2
        cat "$LOG_FILE" >&2
        exit 1
    fi
    sleep 0.1
done

PORT=$(sed -n 's/.*port \([0-9]\+\).*/\1/p' "$LOG_FILE")
URL="http://localhost:$PORT"
echo "Serving $PWD at $URL"

# --disable-gpu-sandbox: Chrome's GPU sandbox can't see the NixOS Vulkan driver
# paths, so WebGPU finds no adapter with it on.
# This blocks until the Chrome instance exits; the EXIT trap then stops the server.
google-chrome-stable \
    --user-data-dir="$PROFILE_DIR" \
    --disable-gpu-sandbox \
    --no-first-run \
    --no-default-browser-check \
    "$URL"
