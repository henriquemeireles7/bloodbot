# How OpenBot's backend works, and what bloodbot copies

This file answers three questions about OpenBot, the app bloodbot replaces,
and says what bloodbot already does about each one. The unticked items in
[PARITY.md](PARITY.md) are the work left. This round covers **Agents** and
**Usage** only. The marketplace and the other sidebar icons come later.

## 1. What can an agent do?

In OpenBot, an agent can use almost everything a person can use, through tools
(MCP calls). The tools fall into these groups:

| Group | Main tools | In bloodbot |
| --- | --- | --- |
| Chat and history | reply, react, attach files, `history_search`, `history_read` | reply, react, attach ✓; history search — |
| Teammates | `send_message`, `interrupt_agent`, `start_task`, `message_task` | messages, interrupt ✓; tasks — |
| Agents admin | `list_agents`, `read_agent`, `create_agent`, `update_profile`, `update_agents`, `delete_agent`, `list_models`, `start_new_chat`, `add_agent_folders`, `set_browser_profile` | all but the last three ✓ |
| Sections | list, create, assign, delete | ✓ |
| Channels | post, read history | ✓ |
| Routines and waits | `create_routine`, `await_event`, `close_wait` | runs routines; agent CRUD — |
| Memory | remember, search, forget | ✓ |
| Skills | install, create, revise, switch, uninstall | ✓ |
| MCP servers | save, test, switch on or off, remove | ✓ |
| Tables | list, query, write, delete | ✓ |
| Files | library: upload, list, organise | ✓ |
| Outputs | dashboards, static sites, HTML pages | — |
| Browser and vault | open, snapshot, click, type, saved logins (the agent never sees the password) | vault store ✓; browser tools — |
| Usage | `read_usage`: percent left and reset time per plan window | tokens per turn ✓; plan windows ✓ |
| Settings | `show_setting`, co-author, API keys | ✓ |

**One safety rule runs through all of it:** an agent may narrow what it can
reach but never widen it. Only the person widens access, turns Computer Use
on, or adds folders. bloodbot enforces this in `src/agent_settings.blood`:
MCP calls pass `by_agent = true`, the web UI routes pass `false`.

## 2. How do the objects relate?

```mermaid
erDiagram
    SECTION ||--o{ AGENT : groups
    AGENT ||--o{ THREAD : "chats and tasks"
    THREAD ||--o{ MESSAGE : holds
    MESSAGE ||--o{ REACTION : gets
    MESSAGE ||--o{ ATTACHMENT : carries
    ATTACHMENT }o--|| LIBRARY_FILE : "is stored as"
    AGENT ||--o{ ROUTINE : runs
    AGENT ||--o{ WAIT : "waits on"
    AGENT ||--o{ MEMORY : keeps
    AGENT }o--o{ SKILL : installs
    AGENT }o--o{ MCP_SERVER : uses
    AGENT }o--|| PROVIDER_ACCOUNT : "signs in with"
    PROVIDER_ACCOUNT ||--o{ USAGE_WINDOW : "has quota in"
    AGENT }o--|| BROWSER_PROFILE : browses with
    AGENT ||--o{ TABLE : creates
    TABLE ||--o{ ROW : holds
```

- **Agent** is the centre. It belongs to one section and has its own chats,
  routines, waits, memories, skills, MCP servers and folders.
- **Provider account** is the sign-in (Claude, Codex, Gemini). Several agents
  can share one, so they share its plan quota.
- **Browser profile** decides whose cookies an agent uses: the shared one,
  its own, or a named one. Separate profiles keep sign-ins apart.
- **Tables** are shared by every agent:
  - Any agent can read any table and write rows in it.
  - The agent that created a table owns it. Only the owner can drop it or
    change its columns (or anyone, once the owner is deleted).
  - One write per call; `ON CONFLICT` upserts are allowed.
  - bloodbot adds one more guard: the `bb_*` system tables cannot be touched
    through the table tools at all.

## 3. Which settings exist, and why?

**Per agent** (Settings → agent; MCP `update_profile`, many at once with
`update_agents`):

| Setting | Values | Why it exists | Agent may change it? |
| --- | --- | --- | --- |
| Provider and model | e.g. claude / opus | quality against cost | ✓ |
| Reasoning effort | none … max | think harder or answer faster | ✓ |
| Backup models | up to 5 | keep working when the main model is busy | ✓ |
| Access | workspace or full | how far the agent's commands reach | only narrow |
| Computer Use | on or off | control of desktop apps | only off |
| Folders | absolute paths | extra places outside the workspace | only remove |
| Notifications | on or off | whether its replies alert the person | ✓ |
| Browser profile | shared, own, named | keep sign-ins apart | ✓ |
| Avatar colour | auto or hue 0–359 | tell agents apart at a glance | ✓ |
| Skills | installed, on or off | reusable know-how | ✓ |

In bloodbot these live in `bb_agents.extra_json` and turn into command-line
flags on every turn:

| Setting | claude | codex |
| --- | --- | --- |
| effort | `--effort` | `-c model_reasoning_effort=` (max becomes xhigh) |
| access workspace | `--permission-mode acceptEdits` | `-c sandbox_mode="workspace-write"` |
| access full | `--permission-mode bypassPermissions` | `-c sandbox_mode="danger-full-access"` |
| folders | `--add-dir` | `-c sandbox_workspace_write.writable_roots=` |
| backup models | `--fallback-model a,b` | — |

**For the whole server:** commit co-author line, API keys and the vault, MCP
servers, and providers (which CLIs are installed and signed in). Each one
exists for one of three reasons: safety (narrow-only for agents, secrets never
echoed), cost and quota (models, effort, backups), or keeping sign-ins apart
(accounts, browser profiles).

## Usage

OpenBot's `read_usage` shows, per provider account, each plan window (five
hours, seven days) with the percent left and the reset time. bloodbot does
the same with no extra calls (`src/plan_usage.blood`):

- **Claude:** every turn's stream has a `rate_limit_event`; its
  `unifiedWindows` (five_hour, seven_day, seven_day_opus, seven_day_sonnet)
  are saved after the turn.
- **Codex:** on each read, the newest rollout file under
  `$CODEX_HOME/sessions` (else `~/.codex/sessions`, last 7 day folders, by
  mtime) is read from its last 256 KB; only the `rate_limits` of the last
  `token_count` line is kept. Chat text is never stored.
- **Stored** as JSON in `bb_settings` key `plan_usage:<provider>`; a new
  reading replaces windows of the same name.

API for the web UI (MCP `read_usage` returns the same, `provider` filters):

```
GET /api/usage/plan[?provider=claude|codex]
{"plans":[{"provider":"claude","window":"five_hour","percent_left":82,
  "resets_at_ms":1798365000000,"status":"allowed","window_minutes":300,
  "seen_ms":1798356000000}],
 "tokens":{...same as /api/usage summary...},"now_ms":1798356100000}
```

`percent_left` is 0..100, or -1 when the provider did not say. `status` is
the provider's (allowed, allowed_warning, rejected) or `reset`: the window
passed its reset time since it was last seen, so it shows 100 until the
next reading.
