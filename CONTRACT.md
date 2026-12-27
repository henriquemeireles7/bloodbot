# BloodBot v0.1.0 Frozen Internal Contract

All source files live in `src/` under `namespace bloodbot` and share `src/types.blood` (DO NOT EDIT `src/types.blood` or `src/main.blood` from parallel subagents).

## Build & Test Command (exact paths on this host)
```sh
export BLOOD_CC=/home/user/.gemini/antigravity-acp/brain/93c7fb7e-414e-4387-a1ec-73a3de1271a4/scratch/bin/clang
export BLOOD_CACHE=/home/user/.gemini/antigravity-acp/brain/93c7fb7e-414e-4387-a1ec-73a3de1271a4/scratch/blood-cache
BLOOD=/home/user/.gemini/antigravity-acp/brain/93c7fb7e-414e-4387-a1ec-73a3de1271a4/scratch/blood-install/bin/blood
$BLOOD check
$BLOOD test
```

## Exact Cross-Module Function Signatures

### Module 1 (`src/store.blood`, `src/board.blood`, `src/tables.blood`, `src/migrate.blood`)
- `pub fn open_store(db_path: str) -> bsqlite.Database needs { std.sys.Fs } fails { bsqlite.Error }`
- (test support, `src/support_tests.blood`) `pub fn open_memory_store() -> bsqlite.Database needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn init_schema(mut db: bsqlite.Database) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn upsert_agent(mut db: bsqlite.Database, a: Agent) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn get_agent(mut db: bsqlite.Database, id: str) -> Option<Agent> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn find_agent_by_name(mut db: bsqlite.Database, name: str) -> Option<Agent> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_agents(mut db: bsqlite.Database) -> Vec<Agent> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn delete_agent(mut db: bsqlite.Database, id: str) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn create_thread(mut db: bsqlite.Database, t: Thread) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn update_thread_session(mut db: bsqlite.Database, thread_id: str, session_id: str, status: str, updated_ms: i64) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn get_thread(mut db: bsqlite.Database, id: str) -> Option<Thread> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_threads(mut db: bsqlite.Database, agent_id: str) -> Vec<Thread> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn add_message(mut db: bsqlite.Database, m: Message) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_messages(mut db: bsqlite.Database, thread_id: str) -> Vec<Message> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn search_messages(mut db: bsqlite.Database, query: str, limit: i64) -> Vec<Message> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn add_memory(mut db: bsqlite.Database, m: Memory) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_memories(mut db: bsqlite.Database, agent_id: str) -> Vec<Memory> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn search_memories(mut db: bsqlite.Database, agent_id: str, query: str, limit: i64) -> Vec<Memory> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn delete_memory(mut db: bsqlite.Database, id: str) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn record_usage(mut db: bsqlite.Database, u: UsageEvent) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_usage(mut db: bsqlite.Database, limit: i64) -> Vec<UsageEvent> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn summarize_usage(mut db: bsqlite.Database) -> UsageSummary needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn record_trace_span(mut db: bsqlite.Database, s: TraceSpan) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_traces(mut db: bsqlite.Database, trace_id: str, agent_id: str, limit: i64) -> Vec<TraceSpan> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn create_approval(mut db: bsqlite.Database, a: ApprovalItem) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_approvals(mut db: bsqlite.Database, status: str) -> Vec<ApprovalItem> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn decide_approval(mut db: bsqlite.Database, id: str, status: str, note: str, decided_ms: i64) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn upsert_routine(mut db: bsqlite.Database, r: Routine) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_routines(mut db: bsqlite.Database) -> Vec<Routine> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn update_routine_run(mut db: bsqlite.Database, id: str, status: str, run_ms: i64) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn send_mailbox(mut db: bsqlite.Database, m: MailboxMessage) needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn list_mailbox(mut db: bsqlite.Database, to_agent: str, only_unread: bool) -> Vec<MailboxMessage> needs { std.sys.Fs } fails { bsqlite.Error }`
- `pub fn mark_mailbox_read(mut db: bsqlite.Database, id: str) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
- Board (`src/board.blood`):
  - `pub fn board_open(mut db: bsqlite.Database, task: BoardTask) -> BoardTask needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_claim(mut db: bsqlite.Database, task_id: str, owner: str, ts: i64) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_next_claim(mut db: bsqlite.Database, owner: str, ts: i64) -> Option<BoardTask> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_done(mut db: bsqlite.Database, task_id: str, result: str, proof_ref: str, what_changed: str, unchecked: str, lesson: str, speed_note: str, ts: i64) -> Result<bool, str> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_list(mut db: bsqlite.Database, status: str, owner: str, tag: str) -> Vec<BoardTask> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_get(mut db: bsqlite.Database, id: str) -> Option<BoardTask> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_search(mut db: bsqlite.Database, query: str, limit: i64) -> Vec<BoardTask> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_tree(mut db: bsqlite.Database, root_id: str) -> Vec<BoardTask> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_log_outcome(mut db: bsqlite.Database, o: BoardOutcome) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_list_outcomes(mut db: bsqlite.Database, task_id: str) -> Vec<BoardOutcome> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn board_gate(mut db: bsqlite.Database, owner: str) -> (bool, str) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn build_pulse(mut db: bsqlite.Database, ts: i64) -> PulsePacket needs { std.sys.Fs } fails { bsqlite.Error }`
- Tables (`src/tables.blood`):
  - `pub fn list_user_tables(mut db: bsqlite.Database, include_system: bool) -> Vec<TableInfo> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn query_table_sql(mut db: bsqlite.Database, sql: str) -> QueryResult needs { std.sys.Fs }`
  - `pub fn execute_table_sql(mut db: bsqlite.Database, sql: str) -> QueryResult needs { std.sys.Fs }`
  - `pub fn delete_user_table(mut db: bsqlite.Database, name: str) -> QueryResult needs { std.sys.Fs }`
- Migration (`src/migrate.blood`):
  - `pub fn migrate_from_openbot(mut db: bsqlite.Database, openbot_dir: str, openbot_config: str, dry_run: bool) -> MigrationReport needs { std.sys.Fs, std.sys.Clock, std.sys.Random, std.sys.Env }`

### Module 2 (`src/providers.blood`, `src/runtime.blood`, `src/scheduler.blood`)
- `pub fn detect_providers() -> Vec<ProviderStatus> needs { std.sys.Fs, std.sys.Env, std.sys.Process }`
- `pub fn run_agent_turn(mut db: bsqlite.Database, agent_id: str, thread_id: str, user_prompt: str, mcp_config_path: str, extra_system_prompt: str) -> TurnOutcome needs { std.sys.Fs, std.sys.Env, std.sys.Process, std.sys.Clock, std.sys.Random }`
- `pub fn cron_matches(expr: str, unix_secs: i64) -> bool`
- `pub fn run_due_routines(mut db: bsqlite.Database, mcp_config_path: str) -> Vec<str> needs { std.sys.Fs, std.sys.Env, std.sys.Process, std.sys.Clock, std.sys.Random }`

### Module 3 (`src/skills.blood`, `src/mcp.blood`, `src/policy.blood`, `src/cli.blood`)
- `pub fn discover_skills(repo_dir: str) -> Vec<SkillInfo> needs { std.sys.Fs, std.sys.Env }`
- `pub fn render_skills_prompt(skills: [SkillInfo], enabled_csv: str) -> str`
- `pub fn detect_blood_browser() -> (bool, str) needs { std.sys.Fs, std.sys.Env, std.sys.Process }`
- `pub fn detect_bloodgate() -> (bool, str) needs { std.sys.Fs, std.sys.Env, std.sys.Process }`
- `pub fn write_mcp_config_file(data_dir: str, self_bin: str, db_path: str, browser_enabled: bool) -> str needs { std.sys.Fs, std.sys.Env, std.sys.Process }`
- `pub fn run_mcp_bridge(db_path: str) -> u8 needs { std.sys.Fs, std.sys.Stdio, std.sys.Clock, std.sys.Random, std.sys.Env }`
- `pub fn build_doctor_report(mut db: bsqlite.Database, db_path: str, repo_dir: str) -> DoctorReport needs { std.sys.Fs, std.sys.Env, std.sys.Process }`
- `pub fn run_cli(args: [str]) -> u8 needs { std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Clock, std.sys.Process, std.sys.Net, std.sys.Random, std.tasks.Tasks }`

### Module 4 (`src/server.blood`, `web/index.html`, `desktop/`)
- `pub fn start_http_server(host: str, port: u16, db_path: str, repo_dir: str) -> u8 needs { std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Clock, std.sys.Process, std.sys.Net, std.sys.Random }`

## v0.4.0 Frozen Additions

### Module 1 v0.4 (`src/runs_store.blood`, `src/v04_store.blood`, `src/store.blood`, `src/migrate.blood`)
- Runs, Steer, Attachments, Thread Controls (`src/runs_store.blood`):
  - `pub fn create_active_run(mut db: bsqlite.Database, r: ActiveRun) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn update_active_run_pid(mut db: bsqlite.Database, run_id: str, pid: i64, updated_ms: i64) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn update_active_run_state(mut db: bsqlite.Database, run_id: str, status: str, trace_id: str, reply_preview: str, error_msg: str, updated_ms: i64, ended_ms: i64) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn get_active_run(mut db: bsqlite.Database, run_id: str) -> Option<ActiveRun> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn list_active_runs(mut db: bsqlite.Database, status: str, parent_run_id: str, limit: i64) -> Vec<ActiveRun> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn enqueue_steer(mut db: bsqlite.Database, m: SteerMessage) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn pop_pending_steers(mut db: bsqlite.Database, run_id: str, thread_id: str) -> Vec<SteerMessage> needs { std.sys.Fs } fails { bsqlite.Error }`
  - (test support, `src/support_tests.blood`) `pub fn list_steers(mut db: bsqlite.Database, thread_id: str) -> Vec<SteerMessage> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn create_attachment(mut db: bsqlite.Database, a: Attachment) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn get_attachment(mut db: bsqlite.Database, id: str) -> Option<Attachment> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn list_attachments(mut db: bsqlite.Database, thread_id: str) -> Vec<Attachment> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn set_thread_pinned(mut db: bsqlite.Database, thread_id: str, pinned: bool, updated_ms: i64) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn set_thread_archived(mut db: bsqlite.Database, thread_id: str, archived: bool, updated_ms: i64) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn rename_thread(mut db: bsqlite.Database, thread_id: str, title: str, updated_ms: i64) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn delete_thread(mut db: bsqlite.Database, thread_id: str) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn append_stream_event(stream_path: str, ev: StreamEvent) needs { std.sys.Fs }`
  - `pub fn read_stream_events(stream_path: str, after_seq: i64) -> Vec<StreamEvent> needs { std.sys.Fs }`
- Companions, Encrypted Vault, External MCP Servers, Group Channels, Team Templates (`src/v04_store.blood`):
  - `pub fn upsert_companion(mut db: bsqlite.Database, c: CompanionNode, token: str) needs { std.sys.Fs, std.sys.Env, std.sys.Random } fails { bsqlite.Error }`
  - `pub fn list_companions(mut db: bsqlite.Database) -> Vec<CompanionNode> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn get_companion_secret(mut db: bsqlite.Database, id: str) -> Option<(CompanionNode, str)> needs { std.sys.Fs, std.sys.Env, std.sys.Random } fails { bsqlite.Error }`
  - `pub fn delete_companion(mut db: bsqlite.Database, id: str) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn save_vault_secret(mut db: bsqlite.Database, id: str, name: str, kind: str, scope: str, secret_value: str, ts: i64) -> VaultItemMeta needs { std.sys.Fs, std.sys.Env, std.sys.Random } fails { bsqlite.Error }`
  - `pub fn list_vault_meta(mut db: bsqlite.Database, kind: str) -> Vec<VaultItemMeta> needs { std.sys.Fs } fails { bsqlite.Error }`
  - (test support, `src/support_tests.blood`; not in the shipped binary) `pub fn reveal_vault_secret(mut db: bsqlite.Database, name: str) -> Option<str> needs { std.sys.Fs, std.sys.Env, std.sys.Random } fails { bsqlite.Error }`
  - `pub fn delete_vault_secret(mut db: bsqlite.Database, id: str) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn upsert_mcp_server(mut db: bsqlite.Database, s: McpServerConfig) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn list_mcp_servers(mut db: bsqlite.Database, only_enabled: bool) -> Vec<McpServerConfig> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn toggle_mcp_server(mut db: bsqlite.Database, id: str, enabled: bool) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn delete_mcp_server(mut db: bsqlite.Database, id: str) -> bool needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn upsert_channel(mut db: bsqlite.Database, ch: Channel) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn list_channels(mut db: bsqlite.Database) -> Vec<Channel> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn post_channel_message(mut db: bsqlite.Database, m: ChannelMessage) needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn list_channel_messages(mut db: bsqlite.Database, channel_id: str, limit: i64) -> Vec<ChannelMessage> needs { std.sys.Fs } fails { bsqlite.Error }`
  - `pub fn apply_team_template(mut db: bsqlite.Database, template_name: str, workspace: str, ts: i64) -> Vec<str> needs { std.sys.Fs, std.sys.Clock, std.sys.Random } fails { bsqlite.Error }`

### Module 2 v0.4 (`src/worker.blood`, `src/companion.blood`)
- `pub fn start_async_run(mut db: bsqlite.Database, self_bin: str, db_path: str, agent_id: str, thread_id: str, prompt: str, parent_run_id: str, role: str) -> Result<ActiveRun, str> needs { std.sys.Fs, std.sys.Env, std.sys.Process, std.sys.Clock, std.sys.Random }`
- (test support, `src/support_tests.blood`) `pub fn exec_run_worker(db_path: str, run_id: str, repo_dir: str) -> u8 needs { std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Process, std.sys.Clock, std.sys.Random }`
- `pub fn exec_run_worker_for(db_path: str, run_id: str, repo_dir: str, thread_id: str) -> u8 needs { std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Process, std.sys.Clock, std.sys.Random }` (v0.4.1: the launcher passes the thread id, saving a database read)
- `pub fn reap_dead_runs(mut db: bsqlite.Database) -> i64 needs { std.sys.Fs, std.sys.Process, std.sys.Clock }` (v0.4.1: marks runs whose worker died as failed)
- `pub fn stop_active_run(mut db: bsqlite.Database, run_id: str) -> bool needs { std.sys.Fs, std.sys.Process, std.sys.Clock }`
- `pub fn host_load_1m() -> f64 needs { std.sys.Fs }`
- `pub fn trigger_webhook_routine(mut db: bsqlite.Database, self_bin: str, db_path: str, routine_id: str, payload: str) -> Result<ActiveRun, str> needs { std.sys.Fs, std.sys.Env, std.sys.Process, std.sys.Clock, std.sys.Random }`
- `pub fn start_companion_server(host: str, port: u16, token: str, workspace: str) -> u8 needs { std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Process, std.sys.Net }`
- `pub fn companion_exec_remote(host: str, port: u16, token: str, action: str, payload_json: str) -> (bool, str) needs { std.sys.Net }`

### Module 3 v0.4 (`src/mcp.blood`, `src/cli.blood`, `src/cli_ops.blood`, `src/cli_v04.blood`)
- `pub fn write_mcp_config_with_db(mut db: bsqlite.Database, data_dir: str, self_bin: str, db_path: str, browser_enabled: bool) -> str needs { std.sys.Fs, std.sys.Env, std.sys.Process }`
- `pub fn cmd_v04_dispatch(cmd: str, opts: CliOpts) -> Option<u8> needs { std.sys.Fs, std.sys.Env, std.sys.Stdio, std.sys.Clock, std.sys.Process, std.sys.Net, std.sys.Random }`

### Module 4 v0.4 (`src/server.blood`, `src/server_v04.blood`, `web/index.html`, `web/app.js`, `web/manifest.webmanifest`, `web/sw.js`, `desktop/src/main.blood`)
- `pub fn handle_v04_route(mut db: bsqlite.Database, req: HttpRequest, db_path: str, repo_dir: str) -> Option<HttpResponse> needs { std.sys.Fs, std.sys.Env, std.sys.Clock, std.sys.Process, std.sys.Net, std.sys.Random } fails { bsqlite.Error }`
- `pub fn save_base64_attachment(mut db: bsqlite.Database, data_dir: str, thread_id: str, filename: str, mime_type: str, data_b64: str) -> Result<Attachment, str> needs { std.sys.Fs, std.sys.Clock, std.sys.Random } fails { bsqlite.Error }`
