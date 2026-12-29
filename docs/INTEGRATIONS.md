# Integrations Guide

`bloodbot` connects directly to your existing local AI CLI subscriptions, free OpenCode models, stdio MCP clients (such as Cursor and Claude Code), and the Apache-2.0 Blood infrastructure stack (`clot`, `freewill`, `bloodserver`) with zero extra LLM API keys required.

Start every integration check with read-only diagnostics:

```sh
bloodbot doctor --json
```

---

## 1. Claude Code (`claude`)

`bloodbot` invokes the installed `claude` CLI using streaming JSON and preserves per-thread session IDs automatically.

1. Install and sign in to Claude Code (`claude --version`).
2. Verify detection: `bloodbot doctor --json` should show `"name": "claude", "available": true, "auth_detected": true`.
3. Create an agent and run a turn:

```sh
bloodbot agent add claude-dev --provider claude --workspace .
bloodbot chat claude-dev "Inspect the open board tasks and propose next steps"
```

---

## 2. OpenAI Codex (`codex`)

`bloodbot` drives `codex exec --json` directly against your ChatGPT/Codex CLI login.

1. Install and authenticate Codex CLI (`codex --version`).
2. Confirm `"name": "codex", "available": true` in `bloodbot doctor --json`.
3. Register an agent:

```sh
bloodbot agent add codex-eng --provider codex --workspace .
bloodbot chat codex-eng "Review recent test failures and summarize root cause"
```

---

## 3. Google Gemini CLI (`gemini`)

`bloodbot` connects to Google Gemini CLI over streaming ACP / JSON-RPC, preserving thread sessions and automatically starting a fresh session if the upstream session expires.

1. Install and sign in to Gemini CLI (`gemini --version`).
2. Confirm `"name": "gemini", "available": true` in `bloodbot doctor --json`.
3. Register an agent:

```sh
bloodbot agent add gemini-ops --provider gemini --workspace .
bloodbot chat gemini-ops "Audit docs and CLI flags for parity"
```

---

## 4. OpenCode Free Models (`opencode`)

Run zero-API-key, zero-subscription turns locally via OpenCode free models or test completely offline with the built-in `mock` driver:

```sh
bloodbot agent add free-coder --provider opencode --workspace .
bloodbot chat free-coder "Summarize this repository structure"

# Fully offline deterministic driver (zero network, zero credentials)
bloodbot agent add offline-bot --provider mock --workspace .
bloodbot chat offline-bot "Smoke test"
```

---

## 5. Cursor & Stdio MCP Clients (`bloodbot mcp-bridge`)

`bloodbot mcp-bridge` exposes the Work Board (`board_*`), persistent memories (`remember`, `search_memories`), shared SQLite tables (`list_tables`, `query_data`, `execute_data`), approvals (`ask_approval`), mailbox (`send_message`), usage, and execution traces over standard stdio JSON-RPC 2.0.

### Cursor (`.cursor/mcp.json` or global `~/.cursor/mcp.json`)

```json
{
  "mcpServers": {
    "bloodbot": {
      "command": "bloodbot",
      "args": ["mcp-bridge"]
    }
  }
}
```

### Claude Code / Generic Stdio MCP Client

Point the client to `bloodbot mcp-bridge` (optionally pass `--db /path/to/bloodbot.db` to isolate a workspace):

```sh
# Read-only MCP tool discovery check
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"cursor-check","version":"0.6.0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | bloodbot mcp-bridge
```

To attach external MCP servers *to* `bloodbot` agents, use `bloodbot mcp add`:

```sh
bloodbot mcp add my-server /path/to/mcp-bin --args '["--stdio"]' --dry-run
```

---

## 6. Connecting Blood Infrastructure (`clot`, `freewill`, `bloodserver`)

`bloodbot` ships **5 built-in real-infrastructure dogfood templates** that wire your local Blood tools directly into agents, `$0` wake-gated routines, and Kanban board cards. All templates preview in `--dry-run` mode by default and never write to SQLite unless `--apply` is passed.

```sh
bloodbot templates list --json
```

### `clot` (Local CI & Secret Gate)

- **Template:** `clot-ci-guard`
- **Commands wired:** `clot check . --format json`, `clot secrets . --json`, `clot fix --dry-run --json`
- **Preview & seed:**
  ```sh
  bloodbot templates show clot-ci-guard
  bloodbot templates apply clot-ci-guard --dry-run
  bloodbot templates apply clot-ci-guard --apply --workspace .
  ```

### `bloodserver` (Fleet Compute & Disk Hygiene)

- **Template:** `bloodserver-fleet-health`
- **Commands wired:** `bloodserver doctor --json`, `bloodserver demo --json` (strictly read-only by default)
- **Preview & seed:**
  ```sh
  bloodbot templates show bloodserver-fleet-health
  bloodbot templates apply bloodserver-fleet-health --dry-run
  bloodbot templates apply bloodserver-fleet-health --apply --workspace .
  ```

### `freewill` (Decision Ledger & Four-Stops Approval Guard)

- **Template:** `freewill-decision-stage`
- **Endpoints & commands wired:** `freewill doctor --json` and local `GET /api/decisions/feed`
- **Safety boundary:** Enforces fail-closed Four-Stops human approval (`bloodbot approvals`) before any spend, live pricing change, payout, or outside human message.
- **Preview & seed:**
  ```sh
  bloodbot templates show freewill-decision-stage
  bloodbot templates apply freewill-decision-stage --dry-run
  bloodbot templates apply freewill-decision-stage --apply --workspace .
  ```

### `spine` + `bloodui` + `bloodflows` & OSS Release Gate

- **`spine-app-builder`:** Full-stack Blood app engineering workflow (`bui-onboard`, `bloodflows`, `blood check && blood test`).
- **`oss-release-readiness`:** Clean-room Apache-2.0 / AGPL-3.0 launch gate checking `clot secrets . --json`, license parity, `AGENTS.md`/`SKILL.md`, and zero personal-path leaks.

---

## 7. Shareable Sanitized Run Replay Cards & Shell Completions

Export any completed run as a shareable Markdown, standalone HTML, or JSON proof card with fail-closed redaction of secret tokens, cookies, vault markers, home directory paths, and private IPs:

```sh
bloodbot export-run latest --format markdown
bloodbot export-run latest --format html > replay.html
bloodbot export-run latest --format json
```

Enable tab completion for your shell:

```sh
# bash
bloodbot completions bash > ~/.local/share/bash-completion/completions/bloodbot

# zsh
bloodbot completions zsh > ~/.zsh/completions/_bloodbot

# fish
bloodbot completions fish > ~/.config/fish/completions/bloodbot.fish
```

Set `NO_COLOR=1` in any CI or scripting environment to suppress ANSI escape codes cleanly.
