#!/usr/bin/env bash
# Serve this directory on a free local port and open it in a dedicated Chrome
# instance. Closing that Chrome window (or Ctrl+C) stops the server.

set -euo pipefail

# Serve the project no matter where the script is called from.
cd "$(dirname "$0")"

# Separate profile so the flags below apply even while the everyday Chrome is
# running. Don't browse the web in this instance: its GPU sandbox is off.
PROFILE_DIR=/tmp/chrome-webgpu

# True on hybrid-graphics machines: an NVIDIA GPU is present, but some other
# GPU (the integrated one) is the primary that drives the display.
has_nvidia_offload_gpu() {
    local vendor_file nvidia=false other_primary=false
    for vendor_file in /sys/class/drm/card*/device/vendor; do
        [[ -r "$vendor_file" ]] || continue
        if [[ $(<"$vendor_file") == 0x10de ]]; then
            nvidia=true
        elif [[ $(cat "${vendor_file%vendor}boot_vga" 2>/dev/null) == 1 ]]; then
            other_primary=true
        fi
    done
    $nvidia && $other_primary
}

# On a hybrid laptop the stock flags give WebGPU no adapter at all. Chrome's
# Vulkan backend exposes the adapters, but it can't be combined with native
# Wayland, and the canvas stays black unless Chrome composites on the same GPU
# that WebGPU renders on. So: Vulkan on, run through XWayland, and offload the
# whole instance to the NVIDIA GPU (__NV_PRIME_RENDER_OFFLOAD is the variable
# that makes the difference; the other two keep GL on the same GPU).
# Left alone on single-GPU machines, where the stock flags already work.
CHROME_ENV=()
CHROME_FLAGS=()
if has_nvidia_offload_gpu; then
    CHROME_ENV+=(
        __NV_PRIME_RENDER_OFFLOAD=1
        __GLX_VENDOR_LIBRARY_NAME=nvidia
        __VK_LAYER_NV_optimus=NVIDIA_only
    )
    CHROME_FLAGS+=(--enable-features=Vulkan --ozone-platform=x11)
fi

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
env "${CHROME_ENV[@]}" google-chrome-stable \
    --user-data-dir="$PROFILE_DIR" \
    --disable-gpu-sandbox \
    "${CHROME_FLAGS[@]}" \
    --no-first-run \
    --no-default-browser-check \
    "$URL"
