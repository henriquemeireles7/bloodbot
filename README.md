# bloodbot

**An open-source, subscription-native AI Agent Operating System written in [Blood](https://blood-lang.org).**

One compiled native binary. Embedded pure-Blood SQLite (`bsqlite`). Zero Electron. Zero LLM API keys required: runs directly on your existing **Claude**, **OpenAI Codex** and **Google Gemini** subscriptions, or on **OpenCode**'s free models.

**Guides:** [Getting started](docs/GETTING-STARTED.md) · [Providers](docs/PROVIDERS.md) · [Approvals](docs/APPROVALS.md) · [Benchmarks](docs/BENCHMARKS.md) · [OpenBot parity](docs/PARITY.md) · [Changelog](CHANGELOG.md)

## Install

```sh
curl -fsSL https://raw.githubusercontent.com/henriquemeireles7/bloodbot/main/install.sh | sh
bloodbot open
```

<details>
<summary>Private-repo fallback (<code>gh api</code>), installer flags &amp; service commands</summary>

While the repo is private, plain `curl` downloads return 404; use the signed-in GitHub CLI instead (`install.sh` and `bloodbot update` both fall back to `gh` automatically):

```sh
gh api repos/henriquemeireles7/bloodbot/contents/install.sh -H 'Accept: application/vnd.github.raw' | sh
```

Works on macOS (Apple silicon) and Linux (x86-64). Verifies `SHA256SUMS`, installs `bloodbot` to `~/.local/bin`, and sets up the background service (`launchd` / `systemd --user`) and desktop app (`BloodBot.app` / app-menu entry).

- Flags: `--version vX.Y.Z`, `--no-service`, `--no-app`, `--dry-run`
- Day-2 commands: `bloodbot service status`, `bloodbot update [--check]`

</details>

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: light)" srcset="assets/mission-control-light.png">
    <source media="(prefers-color-scheme: dark)" srcset="assets/mission-control.png">
    <img src="assets/mission-control.png" alt="bloodbot Mission Control and Chat UI (dark and light themes)" width="820">
  </picture>
</p>

## What it includes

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

## Build from source

Requires [Blood](https://blood-lang.org) `0.0.23` (`blood-toolchain.toml`) and Clang 16+.

```sh
git clone https://github.com/henriquemeireles7/bloodbot.git && cd bloodbot
blood pkg fetch && blood check && blood test && blood build -o build/bloodbot

./build/bloodbot doctor                  # check Claude, Codex, Gemini, blood-browser & clot
./build/bloodbot init                    # initialize ~/.bloodbot/bloodbot.db & mcp-config.json
./build/bloodbot migrate-openbot         # dry-run preview (pass --apply to import)
./build/bloodbot serve --port 7777       # launch Mission Control on http://127.0.0.1:7777
```

## CLI overview

```sh
bloodbot <doctor|init|serve|open|service|app|update>
bloodbot <agent|thread|chat|spawn|runs|board|approvals|mailbox|channel>
bloodbot <tables|memories|skills|routines|usage|traces|vault|mcp|companion|template>
bloodbot <browser|gate|policy|hooks|mcp-bridge|migrate-openbot>
```

See [docs/GETTING-STARTED.md](docs/GETTING-STARTED.md) for full subcommand flags and workflows, and [CHANGELOG.md](CHANGELOG.md) for release history.

## The Blood Stack

Compiled native [Blood](https://blood-lang.org) (`0.0.23`) tools for autonomous engineering—zero Electron, zero Node/Python runtime bloat, embedded `bsqlite`.

| Project | Role | Access / License |
|---|---|---|
| [`clot`](https://github.com/henriquemeireles7/clot) | Sub-100 ms local CI gate, anti-cheat linter, warm worktree pool, merge queue & `clot issue` board | Public OSS · MIT |
| [`bloodkit`](https://github.com/henriquemeireles7/bloodkit) | Shared native runtime & I/O libraries (`http`, `sqlite`, `mcp`, `proc`, `vault`, `otel_sink`, `browser`, `visual`, `resilience`) | Public OSS · MIT |
| **[`bloodbot`](https://github.com/henriquemeireles7/bloodbot)** | Subscription-native AI Agent OS (Claude, Codex, Gemini, OpenCode) with Mission Control & MCP bridge | Public OSS · MIT |
| [`freewill`](https://github.com/henriquemeireles7/freewill) | Headless autonomous MCP orchestrator, OTel collector, sequential A/B engine & Four-Stops governor | Public · BSL 1.1 → AGPLv3 |
| [`bloodspine`](https://github.com/henriquemeireles7/bloodspine) | Production Blood app spine (`packages/*`), live deploy pack (`ops/`), and `starter-app` scaffolder | Public OSS |
| [`decisions`](https://github.com/henriquemeireles7/decisions) | Standalone Blood + macOS Decision & Taste cockpit powered by headless `freewill` | Private · Commercial |

## License

[MIT](LICENSE)
