[![BloodPkg](https://bloodpkg.org/badge/henriquemeireles7/bloodbot.svg)](https://bloodpkg.org/pkg/henriquemeireles7/bloodbot/)

<!-- standalone-oss-split: henriquemeireles7/bloodbot (Apache-2.0) from getzenyOS -->
<div align="center">

<img src="assets/bloodbot-logo.svg" alt="bloodbot" width="220">

<p><strong>An open-source, subscription-native AI Agent Operating System written in <a href="https://blood-lang.org">Blood</a>.</strong><br>
One compiled native binary (~5 MB). Embedded pure-Blood SQLite (<code>bsqlite</code>). Zero Electron. Zero LLM API keys required:<br>
runs directly on your existing <strong>Claude</strong>, <strong>OpenAI Codex</strong>, and <strong>Google Gemini</strong> subscriptions, <strong>OpenCode</strong> free models, or the offline <code>mock</code> driver.</p>

<p>
  <a href="LICENSE"><img alt="License: Apache-2.0" src="https://img.shields.io/badge/license-Apache--2.0-18191b"></a>
  <img alt="Blood 0.0.23" src="https://img.shields.io/badge/Blood-0.0.23-dc1f3a">
  <img alt="Zero Electron" src="https://img.shields.io/badge/Zero%20Electron-native%205MB-18191b">
  <img alt="Zero API Keys" src="https://img.shields.io/badge/Zero%20API%20Keys-subscription--native-18191b">
</p>

<p>
  <a href="#quickstart-60-seconds">Quickstart</a> ·
  <a href="#dogfood-templates-real-blood-infrastructure">Templates</a> ·
  <a href="docs/INTEGRATIONS.md">Integrations</a> ·
  <a href="#architecture">Architecture</a> ·
  <a href="skills/bloodbot/SKILL.md">Agent Skill</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

</div>

> [!NOTE]
> **Status & Trust:** Pre-1.0 (`v0.6.0`); CLI flags and SQLite schema evolve with additive migrations until `1.0`.
> **Zero telemetry & fail-closed local-first:** `bloodbot` never phones home; it invokes only your configured local CLIs/MCP tools, keeps vaults AES-256-GCM encrypted (stdin-only, never printed), enforces `Host`/`Origin` CSRF checks, respects `NO_COLOR=1`, and binds `127.0.0.1` by default.

## Quickstart (60 seconds)

### 1. Install (Homebrew, 1-line, or inspectable checksum-verified route)

**Homebrew** (macOS & Linux) or **one-line install** (verifies `SHA256SUMS` before installing to `~/.local/bin`):

```sh
brew install henriquemeireles7/tap/bloodbot
# or checksum-verified shell installer:
curl -fsSL https://raw.githubusercontent.com/henriquemeireles7/bloodbot/main/install.sh | sh
export PATH="$HOME/.local/bin:$PATH"
bloodbot version
```

**Inspectable / dry-run verified install** (review script and preview changes before touching services or apps):

```sh
curl -fsSL https://raw.githubusercontent.com/henriquemeireles7/bloodbot/main/install.sh -o install-bloodbot.sh
less install-bloodbot.sh
sh install-bloodbot.sh --dry-run
sh install-bloodbot.sh --no-service --no-app
export PATH="$HOME/.local/bin:$PATH"
bloodbot version
```

### Platform & Prerequisites

| Platform | Prebuilt status | Requirements |
|---|---|---|
| macOS 15+ Apple Silicon (`arm64`) | Shipped (`v0.6.0`+) | Optional provider CLI (`claude`, `codex`, `gemini`, `opencode`) or built-in offline `mock` |
| Linux x86-64 | Shipped (`v0.6.0`+) | glibc 2.28+, optional provider CLI or built-in `mock` |
| Linux arm64 (`aarch64`) | Source (`0.6.0`) | Build from source with Blood `0.0.23` + Clang 16+ |
| Windows WSL2 | Shipped via Linux x86-64 binary | WSL2 x86-64; Mission Control opens via `http://127.0.0.1:7777` |

- **Cache / Update / Uninstall:** State lives in `~/.bloodbot/` (override with `--db <path>`). Update via `bloodbot update` or re-running `install.sh`; uninstall with `bloodbot service uninstall; bloodbot app uninstall; rm -f ~/.local/bin/bloodbot` (optionally `rm -rf ~/.bloodbot`).

### 2. First Value in 30 seconds (zero API keys, reversible)

Inspect detected providers and run your first agent turn offline in a disposable database (zero edits to `~/.bloodbot`), or open Mission Control immediately:

```sh
# Read-only environment check (Claude, Codex, Gemini, OpenCode, clot, blood-browser)
bloodbot doctor --json

# Instant offline first turn using the built-in mock provider (auto-cleaned on exit)
(
  demo=$(mktemp -d) && trap 'rm -rf -- "$demo"' EXIT
  bloodbot --db "$demo/demo.db" agent add demo-bot --provider mock --workspace "$demo"
  bloodbot --db "$demo/demo.db" chat demo-bot "Summarize what you can inspect here"
)

# Launch Mission Control locally (http://127.0.0.1:7777) — zero API keys needed with OpenCode free models
bloodbot serve --port 7777
```

See the full runnable walkthrough in [`examples/quickstart/README.md`](examples/quickstart/README.md) and more guides in [`examples/README.md`](examples/README.md), [Integrations](docs/INTEGRATIONS.md), [Getting started](docs/GETTING-STARTED.md), [Providers](docs/PROVIDERS.md), [Approvals](docs/APPROVALS.md), [Benchmarks](docs/BENCHMARKS.md), [OpenBot parity](docs/PARITY.md), and [Changelog](CHANGELOG.md).

<p align="center">
  <img src="assets/demo-animated.svg" alt="bloodbot CLI dogfood templates, Mission Control 5-column Kanban board, and sanitized export-run replay card" width="840">
</p>

## Dogfood Templates (Real Blood Infrastructure)

`bloodbot` ships **5 built-in real-infrastructure dogfood templates** (exposed on both CLI and read-only `GET /api/templates`) — zero placeholder demos, 100% Apache-2.0:

| Template ID | Infrastructure | What it runs |
|---|---|---|
| `clot-ci-guard` | `clot` | `clot check . --format json`, `clot secrets . --json`, `clot fix --dry-run --json` |
| `bloodserver-fleet-health` | `bloodserver` | Read-only `bloodserver doctor --json` and `bloodserver demo --json` load & disk audit |
| `freewill-decision-stage` | `freewill` | `freewill doctor --json` + `GET /api/decisions/feed` with Four-Stops human approval guard |
| `spine-app-builder` | `spine` + `bloodui` + `bloodflows` | Full-stack Blood app engineering (`bui-onboard`, `blood check && blood test`) |
| `oss-release-readiness` | Clean-room OSS gate | `clot secrets . --json`, Apache-2.0/AGPL-3.0 parity, `AGENTS.md`/`SKILL.md`, zero path leaks |

```sh
# List, inspect, and preview (strictly --dry-run by default; zero DB writes)
bloodbot templates list --json
bloodbot templates show clot-ci-guard --json
bloodbot templates apply clot-ci-guard --dry-run

# Seed the template's agent, routine, and Kanban card into SQLite
bloodbot templates apply clot-ci-guard --apply --workspace .

# Export a sanitized, shareable run replay card (strips tokens, cookies, vault markers, home paths, private IPs)
bloodbot export-run latest --format markdown
bloodbot export-run latest --format html > replay.html
bloodbot export-run latest --format json

# Generate tab completions for bash, zsh, or fish (and respect NO_COLOR=1 in CI)
bloodbot completions zsh > ~/.zsh/completions/_bloodbot
```

Checked-in JSON Schemas for automation & CI validation live in [`schemas/doctor.schema.json`](schemas/doctor.schema.json), [`schemas/templates.schema.json`](schemas/templates.schema.json), and [`schemas/export-run.schema.json`](schemas/export-run.schema.json). See [`docs/INTEGRATIONS.md`](docs/INTEGRATIONS.md) for Claude Code, Codex, Gemini CLI, OpenCode, Cursor MCP bridge, and `clot` / `freewill` / `bloodserver` setup.

### AI Agent Quickstart (read-only discovery first)

Paste into Claude Code, Codex, Gemini, or Cursor to inspect your local setup and discover MCP tools before writing config or starting services:

```text
Read skills/bloodbot/SKILL.md first. Use the installed bloodbot binary to run `bloodbot version`, `bloodbot doctor --json`, and `bloodbot status --json`. To inspect the built-in MCP tool catalog without mutating state, send a JSON-RPC `initialize` + `tools/list` request to `bloodbot mcp-bridge`. Report detected providers, database state, and available tools. Stop before creating agents, reading vaults, running migrations with --apply, or installing background services until I confirm.
```

Connect `bloodbot mcp-bridge` to any stdio MCP client:

```json
{"mcpServers":{"bloodbot":{"command":"bloodbot","args":["mcp-bridge"]}}}
```

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="assets/mission-control-light.png">
    <source media="(prefers-color-scheme: dark)" srcset="assets/mission-control.png">
    <img src="assets/mission-control.png" alt="bloodbot Mission Control and Chat UI (dark and light themes)" width="820">
  </picture>
</p>

## Architecture

`bloodbot` compiles into one self-contained ~5 MB native binary built on Layer 1 [`bloodkit`](https://github.com/henriquemeireles7/bloodkit) primitives (`http`, `sqlite`, `mcp`, `vault`, `proc`, `resilience`, `search`, `extract`) and Layer 0 pure [`clot.lib`](https://github.com/henriquemeireles7/clot):

| Capability | What ships in the binary |
|---|---|
| **Multi-provider runtime** | Persistent named agents on Claude (`claude`), OpenAI Codex (`codex`), Google Gemini / Antigravity (ACP), OpenCode free models, and an offline `mock` driver with session resume and zero extra API keys |
| **Mission Control + Chat SPA** | Zero-build, zero-CDN web UI served over pure-Blood HTTP/1.1 + SSE with dark/light parity, streaming tool cards, charts/Mermaid/HTML blocks, file library, approvals, and an installable desktop app |
| **Background runs & subagents** | Detached worker processes (`spawn`, `runs`) with live event streams, per-thread ordering, mid-turn `steer`, full process-tree `stop`, `$0` wake-gated routines, group channels, and async mailbox |
| **Built-in MCP bridge** | `bloodbot mcp-bridge` exposes the Work Board, shared SQLite tables, memories, mailbox, approvals, usage, traces, and `blood-browser` MCP to every turn, plus external MCP server management (`bloodbot mcp`) |
| **Vault & security guards** | AES-256-GCM encrypted local vault (owner-only key, stdin-only save, never printed), localhost `Host`/`Origin` DNS-rebinding & CSRF checks, and secret redaction on streams and logs |
| **OpenBot dry-run migration** | `bloodbot migrate-openbot` previews agents (`AGENTS.md`), skills, and non-sensitive shared tables before applying, and never reads vaults, cookies, tokens, or secrets |

## Speed

Measured with `bun tools/bench.ts --bin ./bloodbot` on v0.5 (`--opt z`) using a throwaway home folder and the built-in `mock` provider (measures bloodbot's own overhead, excluding model latency):

| Measure | macOS (Apple silicon) | Linux (x86-64, busy 8-core server) |
|---|---|---|
| Binary | 4.89 MB | 5.46 MB |
| Cold start, launch to first reply | 3.0 ms | 7.3 ms |
| Memory, idle | 6.4 MB | 9.0 MB |
| Memory per extra agent | 8 to 39 KB | 7 to 8 KB |
| Turn dispatch, p50 / p95 | 2.6 / 4.2 ms | 9.4 / 29 ms |
| Server CPU per turn | 1 ms | 1.3 to 3.7 ms |
| `GET /`, p50 | 0.09 ms | 0.3 ms |

Each agent is a SQLite row until it takes a turn, which is why additional idle agents cost only kilobytes. See [docs/BENCHMARKS.md](docs/BENCHMARKS.md) for build flags, size breakdowns, and per-round numbers.

## CLI overview

```sh
bloodbot <doctor|status|init|serve|open|service|app|update|completions>
bloodbot <templates|export-run|agent|thread|chat|spawn|runs|board|approvals|mailbox|channel>
bloodbot <tables|memories|skills|routines|usage|traces|vault|mcp|companion>
bloodbot <browser|policy|hooks|mcp-bridge|migrate-openbot|fleet>
```

See [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md) for full subcommand flags and workflows, and [CHANGELOG.md](CHANGELOG.md) for release history.

## Build from source (contributors)

<details>
<summary>Build and test from source (Blood 0.0.23 + Clang 16+)</summary>

```sh
blood pkg fetch
blood check
blood test
blood build -o build/bloodbot

./build/bloodbot doctor --json           # inspect Claude, Codex, Gemini, OpenCode, blood-browser & clot
./build/bloodbot init                    # initialize ~/.bloodbot/bloodbot.db & mcp-config.json
./build/bloodbot migrate-openbot         # dry-run preview (pass --apply to import)
./build/bloodbot serve --port 7777       # launch Mission Control on http://127.0.0.1:7777
```

See [CONTRIBUTING.md](CONTRIBUTING.md), [AGENTS.md](AGENTS.md), [CODE_OF_CONDUCT.md](CODE_OF_CONDUCT.md), and [SECURITY.md](SECURITY.md) for contribution workflow, engineering invariants, and private security reporting.

</details>

## Repository Map

| Path | Purpose |
|---|---|
| `src/` | Pure-Blood CLI, runtime, SQLite store, HTTP/SSE server, MCP bridge, vault & tests |
| `web/` | Embedded zero-build Mission Control + Chat SPA assets |
| `desktop/` | Lightweight native desktop wrapper metadata & installer assets |
| `docs/` | [Integrations](docs/INTEGRATIONS.md), getting started, providers, approvals, benchmarks, remote access & parity guides |
| `schemas/` | Checked-in JSON Schemas (`doctor.schema.json`, `templates.schema.json`, `export-run.schema.json`) |
| `examples/` | Disposable offline [60s quickstart](examples/quickstart/README.md) & [examples index](examples/README.md) |
| `skills/` | AI agent skills including [`skills/bloodbot/SKILL.md`](skills/bloodbot/SKILL.md) and [`board-workflow`](skills/board-workflow/SKILL.md) |
| `tools/` | Benchmark harness (`bench.ts`), asset generator, and release helpers |

## Troubleshooting & FAQ

- **`bloodbot: command not found` (`PATH` not updated):** Add `export PATH="$HOME/.local/bin:$PATH"` to `~/.zshrc` or `~/.bashrc`, open a new shell, and run `bloodbot version`.
- **Missing `blood`, `clang`, or OpenSSL:** Prebuilt releases need none of them. Building from source requires Blood `0.0.23` (see [`blood-toolchain.toml`](blood-toolchain.toml)), Clang 16+, and system TLS headers for `bloodkit.http`.
- **Port `7777` already in use:** Pass another port (`bloodbot serve --port 7788`) or check an existing background instance with `bloodbot status --json`.
- **Uninstall or reset cleanly:** Stop and remove services with `bloodbot service uninstall; bloodbot app uninstall; rm -f ~/.local/bin/bloodbot`. For an isolated clean reset without deleting `~/.bloodbot`, test with `--db "$(mktemp -d)/test.db"`.

## Blood Ecosystem (`Apache-2.0`)

All 10 core [Blood](https://blood-lang.org) infrastructure repositories are open source under `Apache-2.0`:

| Repository | Layer | Role |
|---|---|---|
| [`clot`](https://github.com/henriquemeireles7/clot) | Layer 0 | Sub-100 ms local CI gate, AI anti-cheat linter, secret scanner, issue board & merge queue |
| [`bloodkit`](https://github.com/henriquemeireles7/bloodkit) | Layer 1 | Hardened runtime primitives (`http`, `sqlite`, `mcp`, `vault`, `resilience`, `otel_sink`, `proc`, `browser`, `visual`) |
| **[`bloodbot`](https://github.com/henriquemeireles7/bloodbot)** _(this repo)_ | Layer 2 | Subscription-native AI Agent OS, Mission Control UI, Kanban board & stdio MCP bridge |
| [`freewill`](https://github.com/henriquemeireles7/freewill) | Layer 2 | Headless decision ledger, For-You ranking, CRM, Four-Stops money locks & execution telemetry |
| [`openvein`](https://github.com/henriquemeireles7/openvein) | Layer 2 | Pure-Blood LLM router & minimalist Pi agent loop for commercial apps and local models |
| [`hollyblood`](https://github.com/henriquemeireles7/hollyblood) | Layer 2 | Headless video editing, BYO-key AI media generation & 3D motion graphics engine |
| [`bloodui`](https://github.com/henriquemeireles7/bloodui) | Layer 2 | Headless & styled UI primitives, WCAG 2.2 AA themes & static Website/Blog/Docs kit |
| [`bloodflows`](https://github.com/henriquemeireles7/bloodflows) | Layer 2 | Headless transactional workflow engine, reusable business blueprints & SQLite/UI adapters |
| [`bloodserver`](https://github.com/henriquemeireles7/bloodserver) | Layer 2 | Self-hosted fleet control plane: compute balancer, SSH deployer, storage cleaner & macOS cockpit |
| [`spine`](https://github.com/henriquemeireles7/spine) | Layer 3 | Opinionated single-binary full-stack Blood framework composing web, SQLite WAL, auth, jobs, payments, UI & workflows |

## License

[Apache License 2.0](LICENSE). See [NOTICE](NOTICE) for retained MIT attribution from earlier releases.
