# `bloodbot` Examples

Runnable examples and guides for verifying `bloodbot` locally without API keys or global config changes.

| Example / Guide | What it demonstrates | How to run |
|---|---|---|
| [60-Second Offline Quickstart](quickstart/README.md) | Isolated temp `--db`, `doctor --json`, offline `mock` agent turn, Kanban board task, Mission Control preview, and stdio `mcp-bridge` `tools/list` | Follow the copy-paste shell steps in `examples/quickstart/README.md` |
| [`bloodbot` Agent Skill](../skills/bloodbot/SKILL.md) | Read-only diagnostics, disposable `mock` verification, MCP discovery, board commands, and strict vault/migration guardrails | Point Claude Code, Codex, Gemini, or Cursor at `skills/bloodbot/SKILL.md` |
| [Getting Started Guide](../docs/GETTING-STARTED.md) | Full CLI setup, provider configuration, background services, and Mission Control workflows | Read `docs/GETTING-STARTED.md` |
| [Provider Configuration](../docs/PROVIDERS.md) | Subscription-native setup for Claude, OpenAI Codex, Google Gemini (ACP), OpenCode free models, and `mock` | Read `docs/PROVIDERS.md` |

## One-Command Offline Smoke Check

```sh
(
  demo=$(mktemp -d) || exit 2
  trap 'rm -rf -- "$demo"' EXIT
  bloodbot --db "$demo/demo.db" agent add starter --provider mock --workspace "$demo"
  bloodbot --db "$demo/demo.db" chat starter "Confirm you are ready."
  bloodbot --db "$demo/demo.db" status --json
)
```
