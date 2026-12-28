# BloodBot v0.5.0 Native Desktop Shell (`desktop/`)

Pure-Blood GPU-accelerated desktop shell for **BloodBot Mission Control**, built on Blood `0.0.23` and `pkg/ui` (`ui.app.run` + `ui.kit` + `ui.WindowHost`).

It connects directly to the local `bloodbotd` daemon at `http://127.0.0.1:${BLOODBOT_PORT:-7777}` over `std.sys.Net` and provides:
- **Conversation LRU cache (`src/cache.blood`)**: transcripts keyed by `thread_id` under thread-count and byte budgets. Reopening a cached chat paints immediately (the 100-message reopen is timed in `shell_flow_tests.blood`, printed as `BENCH reopen_100_msgs_us=...`) and a `SyncActive` runs after the first frame when the cache is stale. A thread's `updated_ms` from `GET /api/threads` is its cache revision: when the server moves past it the entry is marked stale and resynced on open. Unsent composer drafts are kept per chat.
- **Cmd+K / Ctrl+K command palette (`src/palette.blood`)**: one ranked list (exact prefix > word boundary > substring > subsequence) over chats, agents, the current side chat, quick actions (new chat, activity, `/btw`, approvals, dictation, read aloud) and settings (light/dark theme, live sync). Up/Down/Enter/Escape navigate; opening it focuses the query field.
- **`/btw` side chats (`src/sidechat.blood`)**: a drawer anchored to the latest message of the open chat (Cmd+B or the `/btw` button). It only plans requests to the daemon's side-chat API and applies the responses: `GET/POST /api/threads/{id}/side-chats`, `GET/PUT /api/threads/{id}/side-chat-draft`, `GET/POST /api/side-chats/{id}/messages`. After a send, the shell requests an isolated reply for the saved message with a single POST to `/api/side-chats/{id}/reply`. Reopening and checking reply status are read-only. A failed send puts the text back in the draft; closing saves the draft on the server.
- **Chat and dictation**. Send queues a turn for the open chat. If delivery is uncertain, the draft stays in the composer. Read Aloud speaks the latest assistant reply. On macOS, Dictate asks for consent and requires on-device recognition. Finish Dictation appends speech to the draft. Stop Voice and chat switches cancel recording or playback. The shell uses an owner-only temporary file per utterance and unlinks it on finish or cancellation. Simulated audio supports testing turn-by-turn calls. The native controls support dictation and playback.
- **Live events (`src/stream.blood`)**: `pulse`, `run_delta`, `run_done`, `approval`, `wait_woken` and `invalidate` SSE frames, `Last-Event-ID` resume, capped reconnect backoff, Queue badge (`pending_approvals + active_runs + open_waits`) and deduplicated alerts.

Code layout: `src/shell.blood` holds the pure state and update logic, `src/view.blood` draws both themes and binds the shortcuts, and `src/main.blood` does only IO (HTTP, the voice helper process, files). Live sync polls every 3 s once the first message has been handled (`ui.app.run` has no start hook; the first load happens before the window opens).

Environment: `BLOODBOT_PORT` (daemon port), `BLOODBOT_API_TOKEN`, `BLOODBOT_THEME=light` (start in light mode), `BLOODBOT_VOICE_HELPER` (helper path, default `bloodbot-voice` on `PATH`), `BLOODBOT_VOICE_DRIVER=sim`.

## Prerequisites

### macOS 15+ (Apple Silicon — Metal)
1. **Xcode Command Line Tools 16.3+** (`xcode-select --install`) for Metal SDK, Swift, and Clang 16+.
2. **Blood 0.0.23** installed (`blood --version` reports `0.0.23`).
3. Ensure `bloodbotd` is running locally:
   ```sh
   bloodbot serve --host 127.0.0.1 --port 7777
   ```
4. Optionally build the macOS voice/dictation helper (`ReadAloud.swift`). The script does nothing on other systems:
   ```sh
   cd desktop
   sh build-voice.sh
   export BLOODBOT_VOICE_HELPER="$PWD/bloodbot-voice"
   ```
   The shell starts the helper with a private session file. Launch the shell from this environment to use it. Dictation records for up to 25 seconds. If no text appears, check Microphone and Speech Recognition in macOS Privacy & Security, and confirm that on-device recognition is available for your language.
   ```sh
   cd ..
   ```
5. Build the native shell and bundle into `~/Applications/BloodBot.app`:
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

## Offline Verification Suite (`shell_tests.blood`, `verify_tests.blood`, `shell_flow_tests.blood`)
The cache, palette, side-chat routes, SSE reconnect and simulated-audio voice flows run without display, network or audio hardware. `shell_flow_tests.blood` also renders the shell headlessly in light and dark mode (default, palette, side chat, mic consent, activity sidebar), checks layout and contrast, presses Cmd+K and checks focus, and times the 100-message reopen. The headless and timing tests use host effects, so they are tagged `native` and need the native engine:
```sh
cd desktop
blood check
blood test --engine vm --skip-tag native   # pure state tests
blood test               # everything, native
```

## Headless / Server-Only Environments
On Linux servers without a GPU or display server, run `bloodbot serve` and open the built-in zero-build Mission Control Web UI at `http://127.0.0.1:7777` (served from `web/index.html`).
