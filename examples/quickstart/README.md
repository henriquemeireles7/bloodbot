# BloodBot 60-Second Offline Quickstart

Run a complete, zero-API-key `bloodbot` workflow in a temporary directory using the built-in `mock` provider. Nothing is written to `~/.bloodbot`, no background service is installed, and the temp directory is cleaned up when you are done.

## Prerequisites

- `bloodbot` on your `PATH` (or built locally at `./build/bloodbot`).

## 1. Create an isolated workspace and run read-only diagnostics

```sh
DEMO_DIR=$(mktemp -d)
DB="$DEMO_DIR/bloodbot.db"

bloodbot --db "$DB" version
bloodbot --db "$DB" doctor --json
```

`doctor --json` reports installed provider CLIs (`claude`, `codex`, `gemini`, `opencode`), `clot`, `blood-browser`, and database readiness without modifying external configs.

## 2. Create an offline `mock` agent and run your first turn

```sh
bloodbot --db "$DB" agent add starter \
  --provider mock \
  --workspace "$DEMO_DIR" \
  --title "Starter Agent" \
  --instructions "Give concise, structured answers."

bloodbot --db "$DB" chat starter "Confirm you are ready and list 3 next checks."
```

You should see an immediate reply from the `mock` driver along with persisted thread history and token/latency tracking in `$DB`.

## 3. Inspect persisted threads, board tasks, and usage (machine-readable JSON)

```sh
bloodbot --db "$DB" agent list --json
bloodbot --db "$DB" board open --title "Verify local setup" --owner starter --json
bloodbot --db "$DB" board list --json
bloodbot --db "$DB" status --json
bloodbot --db "$DB" usage --json
```

## 4. Optional: preview Mission Control or MCP bridge

Start the local Mission Control UI against the same temporary database:

```sh
bloodbot --db "$DB" serve --host 127.0.0.1 --port 7777
```

Open `http://127.0.0.1:7777` in your browser, then press `Ctrl+C` to stop.

To inspect the built-in stdio MCP tools without mutating state:

```sh
printf '%s\n%s\n' \
  '{"jsonrpc":"2.0","id":1,"method":"initialize","params":{"protocolVersion":"2025-06-18","capabilities":{},"clientInfo":{"name":"quickstart","version":"0.1.0"}}}' \
  '{"jsonrpc":"2.0","id":2,"method":"tools/list","params":{}}' \
  | bloodbot --db "$DB" mcp-bridge
```

## 5. Clean up

```sh
rm -rf -- "$DEMO_DIR"
```
