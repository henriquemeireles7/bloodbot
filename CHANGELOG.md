# Changelog

Release notes for `bloodbot`.

## What's new in v0.6.0

- **Real-infrastructure dogfood templates (`bloodbot templates list|show|apply` & `GET /api/templates`):** 5 battle-tested Apache-2.0 templates wiring Blood's own tools (`clot-ci-guard`, `bloodserver-fleet-health`, `freewill-decision-stage`, `spine-app-builder`, `oss-release-readiness`). Strictly `--dry-run` preview by default (0 DB writes); `--apply` seeds the agent, `$0` wake-gated routine, and Kanban board card into SQLite.
- **Shareable sanitized run replay cards (`bloodbot export-run <run-id|latest> --format markdown|html|json`):** Generates clean Markdown, standalone escaped HTML, or JSON proof cards with fail-closed redaction stripping secret tokens (`sk-`, `ghp_`, `Bearer`, `xoxb-`, etc.), cookies, vault markers, `/home/<user>/` and `/Users/<user>/` paths, and private IPv4 addresses.
- **Shell completions & `NO_COLOR=1` support:** Added `bloodbot completions <bash|zsh|fish>` covering all top-level commands and subcommands, plus `NO_COLOR=1` / `TERM=dumb` respect across human-readable CLI output.
- **Integrations guide, JSON Schemas & animated demo:** Added [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md), checked-in JSON Schemas (`schemas/{doctor,templates,export-run}.schema.json`), and a silent CSS-keyframe animated demo SVG (`assets/demo-animated.svg`).
- **Onboarding & fast provider checks:** Connects Claude, Codex, Gemini, and OpenCode with fast install-folder version checks, file library, desktop notifications, emoji reactions, ask-user cards, agent sections, and model picker.

## What's new in v0.5.0

- **Install in one line** on macOS (Apple silicon) and Linux (x86-64): `install.sh` downloads the release, checks it against `SHA256SUMS`, and puts `bloodbot` in `~/.local/bin`.
- **Runs in the background** (`bloodbot service install`): a launchd agent on macOS, a systemd user service on Linux. It starts at login and restarts if it dies.
- **A real app** (`bloodbot app install`): `BloodBot.app` in `~/Applications` on macOS and an app-menu entry on Linux. Both open Mission Control in its own window.
- **Self-update** (`bloodbot update`): fetches the latest release, verifies its checksum, tests the new binary, swaps it in and restarts the service. Open windows reload by themselves after an update and keep any half-typed message.
- **Live chat**: replies and tool cards stream in while the provider works. Charts, mermaid diagrams and HTML blocks render in chat. You can send files to agents, and agents can attach files back.
- **Smaller and lighter**: release builds use `--opt z`. The binary is 4.89 MB on macOS and 5.46 MB on Linux (measured on v0.5 with `--opt z`), starts in 3.0 ms on macOS (7.3 ms on Linux), and idles at 6.4 MB on macOS (9.0 MB on Linux). See [Speed](README.md#speed) and [docs/BENCHMARKS.md](docs/BENCHMARKS.md).

## What's new in v0.4.2

- **CLI waits out a busy database:** every CLI command now retries for up to about 1.8 s when another process briefly holds the database write lock, and `spawn` retries creating its thread. Stress test with 8 parallel clients: v0.4.1 failed 3 of 600 spawns with `Error.Busy`, v0.4.2 failed 0.

## What's new in v0.4.1

- **No stranded runs:** workers retry when the database is briefly busy, and the server marks runs whose worker died as failed (checked every minute, 15 s grace).
- **No zombie processes:** workers start detached through a short shell launcher; their errors go to the per-run log.
- **Stop really stops:** stopping a run also ends the provider process it started (for example `claude`).
- **Faster spawn:** about 54 ms to 44 ms per spawn, and 10 to 20% faster under 3 parallel clients.

## What's new in v0.4.0

- **Background runs & subagents** (`bloodbot spawn`, `bloodbot runs`): agents run as separate worker processes with a live event stream, **steer** (send a message into a running turn) and **stop** (kills the real process). Runs on different threads now execute in parallel; turns on the same thread stay in order (per-thread lock).
- **Agent-first chat UI**: Chats is the home screen. Agents are grouped by section, a chat opens straight from an agent, new chats are titled from the first message, and bubbles show "You" and the agent's name. Pin, archive, rename, file attachments, approval cards and an installable PWA.
- **Encrypted vault** (`bloodbot vault`): secrets are sealed with AES-256-GCM; the key file is created once with owner-only permissions and never overwritten. Raw values are never printed. `vault save <name>` reads the secret from stdin, so it stays out of shell history.
- **External MCP servers** (`bloodbot mcp`): add, enable, disable or delete servers; they merge into `mcp-config.json`, written owner-only and only when it changes.
- **Group channels** (`bloodbot channel`), **team templates** (`bloodbot template`), **webhook routines** with a host-load guard, and **remote companion nodes** (`bloodbot companion`) with token auth.
- **Security**: the HTTP API refuses cross-site and DNS-rebinding requests (Host and Origin checks), the chat UI escapes all user data in inline handlers, and steer messages sent in the same millisecond keep their order.

## What ships in v0.1.0

- **Subscription-Native Multi-Provider Runtime**: Runs persistent named agents on **Claude** (`claude` stream-json), **OpenAI Codex** (`codex exec --json`), and **Google Gemini / Antigravity** (ACP JSON-RPC over stdio), plus a built-in `mock` driver for offline testing.
- **Mission Control + Chat Web UI** (`bloodbot serve`): Zero-build, zero-CDN SPA served directly by the pure-Blood HTTP/1.1 + SSE server:
  - **Mission Control**: Live KPIs, ranked **Needs You** approval inbox, active work, subscription & tool readiness, and one-click OpenBot migration.
  - **Chat & Threads**: Multi-agent, multi-thread conversations with session resume, tool-call cards, and message search.
  - **Agents**: Full CRUD, workspace & `AGENTS.md` management, provider/model selection, pause/resume, and memories.
  - **Unified Work Board**: Open, claim, complete (with proof, unchecked items, and lessons), search, dependency trees, outcomes, and `$0` wake gates.
  - **Usage**: Per-provider and per-agent token, turn, and latency telemetry with inline charts.
  - **Traces**: Execution waterfall showing `turn`, `provider`, and `tool` spans with timings and input/output previews.
  - **Tables**: OpenBot-compatible shared structured SQLite tables with SQL query/exec explorer and system-table (`bb_*`) protection.
  - **Skills**: Cross-provider `SKILL.md` discovery and injection across Claude, Codex, and Gemini (ships with 6 open-source starter skills).
  - **Routines & Browser**: Cron routines gated by `$0` checks before waking a model, async agent-to-agent mailbox, and **`blood-browser`** headless browser MCP wiring.
- **Built-in MCP Bridge (`bloodbot mcp-bridge`)**: Attaches BloodBot's own 16 tools (`board_*`, `send_message`, `remember`, `search_memories`, `list_tables`, `query_data`, `execute_data`, `delete_table`, `ask_approval`, `usage_summary`, `list_traces`) plus `blood-browser mcp` to every Claude, Codex, and Gemini turn.
- **Native Blood Desktop Shell (`desktop/`)**: Starter `pkg/ui` GPU client (macOS Metal / Linux Vulkan) talking to local `bloodbotd`.
- **OpenBot Migration (`bloodbot migrate-openbot`)**: Safe dry-run-first importer for agents (`AGENTS.md`), skills, and non-sensitive shared SQLite tables (never reads tokens, cookies, vaults, or secrets).
