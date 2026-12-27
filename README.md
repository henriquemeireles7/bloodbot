# bloodbot

**An open-source, subscription-native AI Agent Operating System written in [Blood](https://blood-lang.org).**

One compiled native binary. Embedded pure-Blood SQLite (`bsqlite`). Zero Electron. Zero LLM API keys required: runs directly on your existing **Claude**, **OpenAI Codex** and **Google Gemini** subscriptions, or on **OpenCode**'s free models.

**Guides:** [Getting started](docs/GETTING-STARTED.md) · [Providers](docs/PROVIDERS.md) · [Benchmarks](docs/BENCHMARKS.md) · [OpenBot parity](docs/PARITY.md)

## On main, coming in the next release

- **Onboarding** that connects your providers and creates your first agent, with an **Import from OpenBot** step: preview first, pick the provider, then import (never reads vaults, cookies or secrets).
- **Four providers:** Claude, Codex, Gemini and OpenCode. Gemini chats now stream live, keep their session, and start a fresh one by themselves if Gemini lost the old one.
- **Fast provider checks:** versions are read from the install folders, so the providers page answers in about 20 ms instead of 1 to 2.6 s.
- **File library**, desktop notifications, emoji reactions, ask-user cards, agent sections and a model picker, plus settings for MCP servers and API keys.

## What's new in v0.5.0

- **Install in one line** on macOS (Apple silicon) and Linux (x86-64): `install.sh` downloads the release, checks it against `SHA256SUMS`, and puts `bloodbot` in `~/.local/bin`.
- **Runs in the background** (`bloodbot service install`): a launchd agent on macOS, a systemd user service on Linux. It starts at login and restarts if it dies.
- **A real app** (`bloodbot app install`): `BloodBot.app` in `~/Applications` on macOS and an app-menu entry on Linux. Both open Mission Control in its own window.
- **Self-update** (`bloodbot update`): fetches the latest release, verifies its checksum, tests the new binary, swaps it in and restarts the service. Open windows reload by themselves after an update and keep any half-typed message.
- **Live chat**: replies and tool cards stream in while the provider works. Charts, mermaid diagrams and HTML blocks render in chat. You can send files to agents, and agents can attach files back.
- **Smaller and lighter**: release builds use `--opt z`. The binary is 4.9 MB on macOS (last measured at v0.5) and 6.0 MB on Linux, it starts in about 3 ms, and it idles at about 6 MB of memory. See [Speed](#speed).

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

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/henriquemeireles7/bloodbot/main/install.sh | sh
```

While the repo is private, plain downloads return 404. Use the signed-in GitHub CLI instead. The script and `bloodbot update` both fall back to `gh` on their own:

```sh
gh api repos/henriquemeireles7/bloodbot/contents/install.sh -H 'Accept: application/vnd.github.raw' | sh
```

The script works on macOS (Apple silicon) and Linux (x86-64). It:

1. Downloads the latest release.
2. Checks it against `SHA256SUMS`.
3. Installs `bloodbot` to `~/.local/bin`.
4. Sets up the background service and the app.

Options:

- `--version vX.Y.Z` installs a specific release.
- `--no-service` and `--no-app` skip those steps.
- `--dry-run` shows what it would do without doing it.

Then:

```sh
bloodbot open            # Mission Control in its own window (starts the server if needed)
bloodbot service status  # is the background server running?
bloodbot update          # move to the newest release (--check only looks)
```

## Quickstart

### Build from source (Blood 0.0.23 + Clang 16+)

```sh
git clone https://github.com/henriquemeireles7/bloodbot.git
cd bloodbot
blood pkg fetch
blood check
blood test
blood build -o build/bloodbot
```

### Run & Dogfood

```sh
# 1. Check installed subscriptions (Claude, Codex, Gemini), blood-browser, and clot
./build/bloodbot doctor

# 2. Initialize local SQLite ledger (~/.bloodbot/bloodbot.db) and MCP config
./build/bloodbot init [--template <name>]

# 3. Preview migrating existing OpenBot agents, skills, and shared tables (dry-run by default)
./build/bloodbot migrate-openbot
./build/bloodbot migrate-openbot --apply

# 4. Launch Mission Control + Chat UI on http://127.0.0.1:7777
./build/bloodbot serve --port 7777
```

## CLI Overview

```sh
bloodbot doctor [--json]
bloodbot init
bloodbot serve [--host 127.0.0.1] [--port 7777]
bloodbot open [--port 7777] [--window] [--dry-run]
bloodbot service <install|uninstall|status|restart> [--json]
bloodbot app <install|uninstall>
bloodbot update [--check] [--dry-run]
bloodbot agent <list|add|show|pause|resume|delete>
bloodbot thread <list|new|show|search|pin|unpin|archive|rename>
bloodbot chat <agent> "<prompt>" [--thread <id>]
bloodbot spawn <agent> "<prompt>" [--role R] [--parent <run>] [--thread <id>]
bloodbot runs <list|show|stream|stop|steer>
bloodbot board <open|claim|next|done|list|show|search|tree|pulse|outcome|gate>
bloodbot usage [--limit 50]
bloodbot traces [--trace <id>] [--agent <id>]
bloodbot tables <list|query|exec|delete>
bloodbot memories <list|add|search|delete>
bloodbot skills <list|show>
bloodbot routines <list|add|run-due>
bloodbot approvals <list|approve|deny>
bloodbot mailbox <list|send|read|dispatch>
bloodbot channel <list|create|post|history>
bloodbot vault <list|save|delete>        # save reads the secret from stdin
bloodbot mcp <list|add|enable|disable|delete>
bloodbot companion <serve|list|add|delete|run>
bloodbot template <list|apply <name>>
bloodbot browser <status|fetch <url>>
bloodbot gate
bloodbot policy <command|path>
bloodbot hooks install
bloodbot mcp-bridge
bloodbot migrate-openbot [--apply]
```

## Speed

Measured with `bun tools/bench.ts --bin ./bloodbot` on the v0.5 code with `--opt z`. The script uses a throwaway home folder and the built-in `mock` provider, so these numbers are bloodbot's own overhead and leave out model time.

| Measure | macOS (Apple silicon) | Linux (x86-64, busy 8-core server) |
|---|---|---|
| Binary | 4.89 MB | 5.46 MB |
| Cold start, launch to first reply | 3.0 ms | 7.3 ms |
| Memory, idle | 6.4 MB | 9.0 MB |
| Memory per extra agent | 8 to 39 KB | 7 to 8 KB |
| Turn dispatch, p50 / p95 | 2.6 / 4.2 ms | 9.4 / 29 ms |
| Server CPU per turn | 1 ms | 1.3 to 3.7 ms |
| `GET /`, p50 | 0.09 ms | 0.3 ms |

The Linux machine was shared with other builds during the run (load average about 10), so its timings are noisy upper bounds. Each agent is a database row until it takes a turn, which is why one more agent costs only kilobytes. During a turn, the provider's own CLI (for example `claude`) runs as a separate process.

[docs/BENCHMARKS.md](docs/BENCHMARKS.md) covers build flags, compile times and each speed round.

## License

[MIT](LICENSE)
