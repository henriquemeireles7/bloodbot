---
name: bloodbot
description: Inspect, test, and operate bloodbot — a compiled subscription-native AI Agent OS with Mission Control, Kanban work board, offline mock driver, and stdio MCP bridge.
---

# `bloodbot` Agent Skill

Use this skill to inspect a local `bloodbot` environment, run zero-API-key offline verification turns, discover built-in MCP tools, and coordinate work on the Kanban board.

## When to Use

- Checking installed AI CLI providers (`claude`, `codex`, `gemini`, `opencode`), `clot`, `blood-browser`, and local database health.
- Discovering and previewing the 5 built-in real-infrastructure dogfood templates (`bloodbot templates list|show|apply`).
- Exporting fail-closed sanitized run replay cards (`bloodbot export-run <run-id|latest> --format markdown|html|json`) or shell completions (`bloodbot completions <bash|zsh|fish>`).
- Running fast offline smoke tests against a disposable SQLite database using the built-in `mock` provider.
- Connecting an MCP client to `bloodbot mcp-bridge` or inspecting available tools (see `docs/INTEGRATIONS.md`).
- Coordinating multi-agent tasks via `bloodbot board`, `agent`, `channel`, and `mailbox`.

## Read-Only Diagnostics (Always Start Here)

Run these read-only commands first. They do not mutate `~/.bloodbot` or install background services:

```sh
bloodbot version
bloodbot doctor --json
bloodbot status --json
bloodbot templates list --json
```

Report detected providers, database state, and any missing prerequisites before proposing state changes.

## Dogfood Templates, Sanitized Run Exports & Completions

All 5 built-in dogfood templates (`clot-ci-guard`, `bloodserver-fleet-health`, `freewill-decision-stage`, `spine-app-builder`, `oss-release-readiness`) default to `--dry-run` (zero DB writes) unless `--apply` is explicitly passed:

```sh
bloodbot templates show clot-ci-guard --json
bloodbot templates apply clot-ci-guard --dry-run --json
# Only with explicit confirmation:
bloodbot templates apply clot-ci-guard --apply --workspace . --json

# Export a sanitized shareable proof card (secrets, cookies, vault markers, home paths & private IPs stripped)
bloodbot export-run latest --format markdown
bloodbot export-run latest --format json

# Generate shell completions (bash, zsh, fish); set NO_COLOR=1 for plain CI output
bloodbot completions zsh
```

## Offline `mock` Quickstart (Zero API Keys, Disposable DB)

Verify agent creation, chat turns, and board state inside an isolated temp directory without touching `~/.bloodbot`:

```sh
(
  demo=$(mktemp -d) || exit 2
  trap 'rm -rf -- "$demo"' EXIT
  DB="$demo/demo.db"
  bloodbot --db "$DB" agent add demo-bot --provider mock --workspace "$demo"
  bloodbot --db "$DB" chat demo-bot "Summarize what you can inspect here"
  bloodbot --db "$DB" status --json
)
```

## Built-In Stdio MCP Bridge (`mcp-bridge`)

Discover the built-in MCP tool catalog without mutating state by sending `initialize` + `tools/list`:

```sh
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"agent-check","version":"0.1.0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | bloodbot mcp-bridge
```

Standard MCP client config:

```json
{"mcpServers":{"bloodbot":{"command":"bloodbot","args":["mcp-bridge"]}}}
```

## Kanban Board & Team Basics

Coordinate tasks across agents through the shared board instead of chat chatter (also see [`skills/board-workflow/SKILL.md`](../board-workflow/SKILL.md)):

```sh
bloodbot board list --json
bloodbot board open --title "Short task title" --owner <agent> --json
bloodbot board claim <id> --owner <agent>
bloodbot board next --owner <agent>
bloodbot board done <id> --result "Verified" --proof-ref "<sha-or-cmd>" --what-changed "..." --unchecked "none" --lesson "..."
bloodbot agent list --json
bloodbot channel list --json
bloodbot mailbox list --json
```

## Strict Safety Rules

- **Never read vaults, secrets, keys, cookies, or tokens** (never run `vault get`, never print `~/.bloodbot` encryption keys, password hashes, or auth tokens into chat, files, or logs).
- **Never apply OpenBot migrations without explicit user approval and `--apply`.** Always run `bloodbot migrate-openbot` in dry-run preview mode first; `migrate-openbot` skips vaults, cookies, and tokens by design.
- **Never install background services (`service install`), bind `--host 0.0.0.0` without auth, or modify `~/.bloodbot`** until the user explicitly confirms.
- **Keep `--json` clean** and use a disposable `--db` path for all exploratory tests.
