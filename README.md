# bloodbot

**An open-source, subscription-native AI Agent Operating System written in [Blood](https://blood-lang.org).**

One compiled native binary. Embedded pure-Blood SQLite (`bsqlite`). Zero Electron. Zero LLM API keys required — runs directly on your existing **Claude**, **OpenAI Codex**, and **Google Gemini** subscriptions.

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
# 1. Check installed subscriptions (Claude, Codex, Gemini), blood-browser, and bloodgate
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

## License

[MIT](LICENSE)
