# OpenBot feature parity ledger

This is the single list of what bloodbot must do before it adds its own spin
(deploy infrastructure, `clot` CI/CD). A watcher reads this file on `main`
every 5 minutes: while any `- [ ]` item is left and the agent is idle, it wakes
the agent with "Continuous shipping and improving until we have feature parity".

Rules for ticking an item:
- `[x]` only when it works end to end: API, web UI, and an agent tool (MCP)
  where the item says so, with a test, landed on `main`.
- Each shipped item gets three speed rounds (measure, fix the slowest part,
  measure again) before it is ticked.
- Agents must be able to do everything a person can do in Settings.

## 1. Chat
- [x] Agents, threads and messages with session resume (claude, codex, gemini ACP, opencode)
- [x] Stop and steer a running turn (API + MCP `steer_run`)
- [x] Pin, archive and rename threads; message search
- [x] Streaming replies: text appears word by word while the provider writes (live run events, claude token deltas, codex items)
- [x] Live tool cards: each tool call shows as a card that updates from running to done/failed (live and in saved replies)
- [x] Markdown rendering with code blocks and a copy button (plus tables, task lists, strikethrough, rules, autolinks)
- [x] Charts, mermaid diagrams and static html blocks rendered in chat (bar/line/area/pie/gauge/scatter/funnel SVG charts, flowchart + sequence diagrams, html in a no-script sandbox; no CDN)
- [x] Attachments: upload, paste and drag files into a message; the agent receives them
- [x] Agent can attach files to its reply (MCP `attach_files_to_response`)
- [x] Reactions on messages (UI + MCP `react_to_user_message`)
- [x] Ask-user cards: questions and confirm cards that wait for the answer (MCP `ask_user`, `ask_ui`)

## 2. Files
- [x] File library: every attachment and agent file in one place, with folders, search and preview
- [x] Agent can organize the library (MCP `list_library_folders`, `organize_library`, `list_library`)
- [x] Read images and documents attached to a chat (MCP `read_image`, `read_document`)

## 3. Agents and settings (everything a person can do, an agent can do)
- [x] Create, update and delete agents (API)
- [x] Agent tools for agents: `create_agent`, `read_agent`, `update_profile`, `delete_agent`
- [x] Sections in the sidebar (UI + MCP `list_sections`, `create_section`, `assign_agent_section`)
- [x] Model and provider picker per agent in Settings, also by MCP (`list_models`)
- [x] MCP servers: add, test, enable, remove from UI and by MCP (`save_mcp_server`, `test_mcp_server`, `set_mcp_server_enabled`, `remove_mcp_server`)
- [x] API keys: save, list (names only), remove from UI and by MCP; never echoed (`save_api_key`, `list_api_keys`, `remove_api_key`)
- [x] Commit co-author setting (MCP `set_commit_co_author`; agents get the trailer line in their system prompt)
- [x] Settings page that covers every setting above in one place (`read_settings` gives agents the same view)
- [x] Run settings per agent: reasoning effort, access (full or workspace), Computer Use, notifications, avatar colour, extra folders, backup models, browser profile (API + MCP `update_profile`; an agent may only narrow them; they reach the claude and codex command lines)
- [x] One change to many agents (MCP `update_agents`, `POST /api/agents/bulk`), each agent reported on its own
- [x] Web UI controls for the run settings above (frontend owner)
- [x] Live status in the agent list: idle or working, queued messages and why, turn start, last activity, open waits (MCP `list_agents`)
- [x] Start a fresh chat for an agent (MCP `start_new_chat`)
- [x] Extra folders asked for by an agent, granted by the user through an approval (MCP `add_agent_folders`)
- [x] Named browser profiles that really keep cookies apart (MCP `set_browser_profile`)
- [x] Install and switch skills per agent (`read_agent` lists skills with state and version)

## 4. Skills
- [x] SKILL.md loader across providers
- [x] Create a skill from chat and from the UI (MCP `create_skill`)
- [x] Revise, enable, disable and uninstall skills (MCP `revise_skill`, `set_skill_enabled`, `uninstall_skill`)
- [x] Skill editor in the web UI

Bot-created skills live in `$BLOODBOT_HOME/bot-<space>-skills`. The default space is `local`. To separate workspaces under one data directory, launch each daemon with its own `BLOODBOT_SPACE_ID` (1 to 64 lowercase letters, digits, underscores or hyphens, excluding `global` and `shared`). This setting scopes bot skills only. Use separate data directories for full separation. Invalid IDs disable bot skill writes.

The built-in MCP bridge can read operator skills and change only bot-owned skills in its configured space. Skill names, descriptions and tool arguments cannot change ownership. Global skills created in the web editor stay under operator control.

## 5. Memory
- [x] Remember and search memories (API + MCP)
- [x] Forget and list memories by MCP; essential vs searchable inclusion injected into the prompt

## 6. Routines, waits and tasks
- [x] Cron routines with a $0 gate command
- [x] Webhook routines
- [x] Routine CRUD by MCP (`create_routine`, `update_routine`, `delete_routine`, `test_routine`)
- [x] Wait for an event and wake on it (MCP `await_event`, `close_wait`, `list_waits`)
- [x] Background tasks (threads) an agent starts and follows (MCP `start_task`, `message_task`, `close_task`)
- [x] History search across chats (MCP `history_search`, `history_read`)

## 7. Team
- [x] Async mailbox between agents (`send_message`)
- [x] Channels (post, history)
- [x] Subagents (spawn, list, stop)
- [x] Unified Work Board (open, claim, done, pulse, search)
- [x] Approvals queue
- [x] Interrupt another agent (MCP `interrupt_agent`)

## 8. Data
- [x] Shared tables with `bb_*` system-table protection (API + MCP)
- [x] Usage and traces
- [x] Plan usage per provider account: percent left and reset time for each window (MCP `read_usage`, `GET /api/usage/plan`)

## 9. Browser and vault
- [x] Vault store (API)
- [x] Browser tools for agents (open, snapshot, click, type, run_script) through blood-browser
- [x] Saved logins: list logins and submit a secret into a page without the agent seeing it

## 10. Outputs
- [x] Dashboards: cards an agent writes and the UI shows
- [x] Static sites: publish, replace, list, delete

## 11. Platforms
- [x] Linux x86-64 and macOS arm64 binaries with SHA256SUMS
- [x] One-line installer with checksum check
- [x] Daemon service at login (launchd, systemd --user)

## After parity: our own spin (do not start before the list above is done)
- Deploy apps from bloodbot onto our own servers (`clot`: CI/CD and infra in Blood)
- Native desktop shell with live streaming

## Cutover Hardening & Production Readiness

All 8 self-hosted cutover blockers are landed and verified ahead of the 48-hour shadow window (see [`docs/REMOTE-ACCESS.md`](REMOTE-ACCESS.md) and [`docs/CUTOVER-CHECKLIST.md`](CUTOVER-CHECKLIST.md)):

1. **CRM & Channel Inbox wake bridge (`a173f8c`)** — `/api/crm/wake` webhook ingestion with HMAC verification and Four-Stops guard.
2. **Live fleet status + ETag/SSE (`55c45af`)** — MCP `list_agents` parity, expired wait exclusion, `304 Not Modified` digests, and `/api/agents/status/stream`.
3. **Reactive wakeup engine (`26df05d`)** — Idempotent `bb_reactive_wakes` dispatch for event waits and background tasks (`start_task`, `message_task`, `close_task`) with active-turn steering and load guard.
4. **Signed remote auth & mobile PWA (`6dbd45e`)** — Salted password hash (`bloodbot auth-hash`), `HttpOnly`/`Secure` `bb_session` cookies, Tailscale/Caddy proxy & CSRF guards, and iPhone Safari PWA login gate.
5. **Browser & TOTP 2FA parity (`4bf94e5`)** — RFC 6238 TOTP injection via saved logins without exposing secrets to agents, plus screenshot & browser MCP parity.
6. **Mac Companion parity (`1aa1e99`)** — `user_computer` MCP (`health`, `list`, `read`/`write`, gated `screenshot`) and `bloodbot companion-plist` LaunchAgent installer.
7. **Hardened agent controls & Wave 2 web UI (`78761a6`, `77e02d7`)** — Run-settings narrowing enforcement, per-agent skills lifecycle, `add_agent_folders` approval flow, and Mission Control history search reader (`Cmd+Shift+F`).
8. **Routine lifecycle signals & runs history (`d08ce69`)** — `routine_no_update`, `routine_report_failure` (secret-redacted + trace spans), `complete_routine`, webhook parity, and `/api/routines/:id/runs`.
