# bloodbot

**An open-source, subscription-native AI Agent Operating System written in [Blood](https://blood-lang.org).**

One compiled native binary. Embedded pure-Blood SQLite (`bsqlite`). Zero Electron. Zero LLM API keys required — runs directly on your existing **Claude**, **OpenAI Codex**, and **Google Gemini** subscriptions.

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
./build/bloodbot init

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
bloodbot thread <list|new|show|search>
bloodbot chat <agent> "<prompt>" [--thread <id>]
bloodbot board <open|claim|next|done|list|show|search|tree|pulse|outcome|gate>
bloodbot usage [--limit 50]
bloodbot traces [--trace <id>] [--agent <id>]
bloodbot tables <list|query|exec|delete>
bloodbot memories <list|add|search|delete>
bloodbot skills <list|show>
bloodbot routines <list|add|run-due>
bloodbot approvals <list|approve|deny>
bloodbot mailbox <list|send|read|dispatch>
bloodbot browser <status|fetch <url>>
bloodbot gate
bloodbot policy <command|path>
bloodbot hooks install
bloodbot mcp-bridge
bloodbot migrate-openbot [--apply]
```

## License

[MIT](LICENSE)
