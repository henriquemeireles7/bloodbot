# BloodBot Native Desktop Shell (`desktop/`)

Pure-Blood GPU-accelerated desktop client for **BloodBot Mission Control**, built on Blood `0.0.23` and `pkg/ui` (`ui.app.run` + `ui.WindowHost`).

It connects directly to the local `bloodbotd` daemon at `http://127.0.0.1:7777` over `std.sys.Net` (`GET /api/pulse`) and renders live agent fleet counts, work-board status, approval alerts, and usage totals. Native OS dock badges, menu bars, and desktop notifications wire into `pkg/ui.desktop` (`ui.desktop.Host`).

## Prerequisites

### macOS 15+ (Apple Silicon — Metal)
1. **Xcode Command Line Tools 16.3+** (`xcode-select --install`) for Metal SDK and Clang 16+.
2. **Blood 0.0.23** installed (`blood --version` reports `0.0.23`).
3. Ensure `bloodbotd` is running locally:
   ```sh
   bloodbot serve --host 127.0.0.1 --port 7777
   ```
4. Build and launch the native desktop app:
   ```sh
   cd desktop
   blood pkg fetch
   blood build --release -o bloodbot-desktop
   ./bloodbot-desktop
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
