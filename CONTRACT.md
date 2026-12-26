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
- `pub fn open_memory_store() -> bsqlite.Database needs { std.sys.Fs } fails { bsqlite.Error }`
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
