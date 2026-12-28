# Runtime controls

## Restart a server with active background runs

`bloodbot service restart` and an update that restarts the installed service
allow active workers to finish a provider turn. The default window is 15
seconds. Set `BLOODBOT_RUN_DRAIN_MS` to a number between 100 and 300000 to
change it. A restart can still interrupt work if the deadline passes.

A new background run normally starts immediately. During the window it stays
queued. At a turn boundary a worker saves a redacted checkpoint and hands off
pending steering messages. A new worker claims the queue entry once and
continues with those messages. A lease number prevents superseded workers from
changing the checkpoint. After a crash the existing worker sweep reports a
failed run instead of replaying arbitrary tool calls.

- `GET /api/runtime/drain` shows the deadline and counts of running and queued runs.
- `POST /api/runtime/drain` with `{"drain_ms":30000,"reason":"maintenance"}`
  starts a window without restarting the server.
- `POST /api/runtime/drain/clear` ends it early. The next routine tick
  picks up queued work, in batches of up to 20 once per minute.
- Binding a fresh listener clears a prior drain.

## Computer use

Enable both browser and computer access for the agent, and list the vision
model among its configured subscription backups. During a background run the
MCP tool `computer_enter_mode` accepts `vision_model`, optional
`vision_provider` and a reason. The server derives the caller and run from
the worker context. The first selection pins the pair for that run. It
affects the next steering step, without generating a turn by itself.
`computer_leave_mode` restores the main model for subsequent steps.
`GET /api/computer/session?run_id=...` shows the active pair.

For human takeover send JSON to `POST /api/computer/takeover/<action>`.
Use the browser profile as `screen_id` (default `shared`).
`request` reserves up to 30 minutes for the handover. `acquire` starts the
human lease. Send the same `human_id` to `heartbeat` or `release`.
The lease defaults to five minutes and accepts an optional `lease_ms`.
Check it with `GET /api/computer/takeover?screen_id=shared` or
`computer_takeover_status`. The lease blocks new actions, including vault
fills. It does not interrupt an action already in progress.

The browser guard strips repeat screenshots and refuses an identical click
after the URL, title and visible text stayed unchanged. The embedded Chromium
driver also checks that a click has one match and probes DevTools within
two seconds before acting. A failed probe can trigger one fresh launch per
ten minutes. External browser drivers provide their own connection checks.

## Memory and webhook boundaries

A normal turn has no verified workspace ID. It recalls the agent's unscoped
isolated notes and legacy agent or shared memories. The prompt marks recalled
text as untrusted, includes attribution and limits the block to 4096 bytes.
Webhook authentication runs before end-date and keyword or field checks.
Rejected events start no worker.

[Formal models and corresponding Blood tests](formal-models/README.md)
