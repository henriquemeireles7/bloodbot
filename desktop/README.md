# BloodBot v0.5.0 Native Desktop Shell (`desktop/`)

Pure-Blood GPU-accelerated desktop shell for **BloodBot Mission Control**, built on Blood `0.0.23` and `pkg/ui` (`ui.app.run` + `ui.kit` + `ui.WindowHost`).

It connects directly to the local `bloodbotd` daemon at `http://127.0.0.1:${BLOODBOT_PORT:-7777}` over `std.sys.Net` and provides:
- **Live SSE Event Feed (`desktop/src/stream.blood`)**: parses `pulse`, `run_delta`, `run_done`, `approval`, and `wait_woken` frames.
- **Live Fleet Status Panel**: renders `/api/agents/status` counts (`working`, `idle`, `paused`, `queued`, `open_waits`) and agent rows.
- **Pending Approvals Action Bar**: Approve or Deny queued approvals via `POST /api/approvals/<id>/decide`.
- **Dock Badge & Deduplicated Native Alerts**: tracks `pending_approvals + active_runs + open_waits` and emits notifications only on newly arrived approvals, newly completed runs, or woken waits.
- **Quick Actions**: Refresh, Live Auto-Sync toggle (3 s timer), Open Full Mission Control (`http://127.0.0.1:<port>`), Dismiss Alerts, and Quit.

## Prerequisites

### macOS 15+ (Apple Silicon — Metal)
1. **Xcode Command Line Tools 16.3+** (`xcode-select --install`) for Metal SDK and Clang 16+.
2. **Blood 0.0.23** installed (`blood --version` reports `0.0.23`).
3. Ensure `bloodbotd` is running locally:
   ```sh
   bloodbot serve --host 127.0.0.1 --port 7777
   ```
4. Build and bundle into `~/Applications/BloodBot.app`:
   ```sh
   cd desktop
   blood pkg fetch
   blood build --release -o bloodbot-desktop
   cd ..
   bloodbot app install --dock --native
   ```
   Or install in menu-bar-only mode (`LSUIElement = true`):
   ```sh
   bloodbot app install --menubar --native
   ```

### Linux (x86_64-v3 / arm64 — Vulkan + `wgpu-native`)
1. **Clang 16+** (`export BLOOD_CC=$(which clang)`).
2. **Vulkan loader & GPU driver** (e.g. `libvulkan1`, `mesa-vulkan-drivers` or NVIDIA Vulkan ICD) and **`wgpu-native`** library available on your linker path (`LD_LIBRARY_PATH` / `/usr/local/lib`).
3. Wayland or X11 development runtime libraries (`libwayland-client0` / `libx11-6`).
4. Start `bloodbotd` and build:
   ```sh
   bloodbot serve --host 127.0.0.1 --port 7777 &
   cd desktop
   blood pkg fetch
   blood build --release -o bloodbot-desktop
   ./bloodbot-desktop
   ```

## Headless / Server-Only Environments
On Linux servers without a GPU or display server, run `bloodbot serve` and open the built-in zero-build Mission Control Web UI at `http://127.0.0.1:7777` (served from `web/index.html`).
