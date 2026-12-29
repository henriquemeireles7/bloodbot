# 48-Hour Shadow Cutover Runbook (OpenBot → BloodBot)

Operational checklist to migrate from OpenBot Cloud to self-hosted `bloodbot` with a 48-hour parallel shadow window and single-command rollback.

---

## Rehearse on an isolated copy first

Keep the source running. Use a new private data folder and an empty destination for each rehearsal. The following example reads the default OpenBot folders on Linux. Adjust the two source paths for other installations.

```sh
umask 077
trial=$(mktemp -d)
export BLOODBOT_HOME="$trial/primary"
mkdir "$BLOODBOT_HOME"
bloodbot --db "$trial/source.db" migrate-openbot --openbot-dir "$HOME/OpenBot" --openbot-config "$HOME/.config/OpenBot"
# Review the dry run before applying to the private copy.
bloodbot --db "$trial/source.db" migrate-openbot --openbot-dir "$HOME/OpenBot" --openbot-config "$HOME/.config/OpenBot" --apply
bloodbot --db "$trial/source.db" fleet export --openbot-root "$HOME/OpenBot" --out "$trial/fleet.gz"
export BLOODBOT_HOME="$trial/secondary"
mkdir "$BLOODBOT_HOME"
bloodbot --db "$trial/clone.db" fleet import --openbot-root "$trial/layout" --bundle "$trial/fleet.gz"
# Apply only to an empty destination after checking the preview.
bloodbot --db "$trial/clone.db" fleet import --openbot-root "$trial/layout" --bundle "$trial/fleet.gz" --apply
bloodbot --db "$trial/clone.db" fleet checklist
```

The compressed bundle is private, unencrypted data. It includes filtered messages, memories, instructions and tables. Its checksum detects corruption. Only restore trusted bundles. Keep the originals until you have compared the table data and indexes, history, agent assignments and skipped records. The importer skips orphaned threads, traces and potentially sensitive material. It rebuilds supported schema metadata without executing source SQL. Review complex defaults, triggers, foreign keys, expression indexes and partial indexes separately.

Imported routines are paused. Check each local time zone, instruction, workspace and script path before enabling one scheduler. Transfer reviewed scripts and repositories separately. Reconnect accounts on the new host. Provider sessions, cookies, OAuth grants and vault contents are excluded. Test a new thread, a reply to a teammate and a channel handoff before starting the shadow window.

## Pre-Flight Verified Evidence (`d08ce69`)

Measured live against `$HOME/OpenBot` and the compiled `bloodbot` binary (`10.33 MB`) with remote password auth enabled:

| Check | Verified Result |
|---|---|
| `bloodbot migrate-openbot --dry-run --json` | **209.6 ms**, exit `0` — discovered **20 active agents**, **38 skills**, **62 shared SQLite tables** |
| Sensitive OpenBot exclusions | Auto-skipped **5** sensitive internal tables (`browser_profile_proxies`, `browser_proxies`, `crm_private_fields`, `proactive_assistance_accounts`, `projection_provider_sessions`) + **1** secret-flagged `AGENTS.md`; **0** vault/cookie/secret reads |
| Cold start (5-run median) | **4.09 ms** |
| MCP 7-call batch (5-run median) | **6.21 ms** |
| `POST /api/auth/login` p95 | **0.96 ms** |
| `GET /api/agents/status` p95 | **1.48 ms** (`304 Not Modified`: **0.50 ms**) |
| `GET /api/history/search` p95 | **1.50 ms** |
| Idle / peak RSS | **14.07 MB / 14.53 MB** |

---

## Step 1 · Self-Hosted VPS & Remote Access Setup (`cl-05e8`)

Keep `bloodbot` bound to loopback (`127.0.0.1`) behind HTTPS TLS termination. Full reference: [`docs/REMOTE-ACCESS.md`](REMOTE-ACCESS.md).

1. **Generate salted password hash and webhook secret:**
   ```bash
   bloodbot auth-hash 'your-strong-passphrase'
   # Output: sha256$<salt_hex>$<hash_hex>
   openssl rand -hex 32   # use for BLOODBOT_WEBHOOK_SECRET
   ```
2. **Configure environment** (via `~/.config/systemd/user/bloodbot.service.d/remote-auth.conf`, `chmod 600`):
   ```ini
   [Service]
   Environment="BLOODBOT_PASSWORD_HASH=sha256$<salt>$<hash>"
   Environment="BLOODBOT_TRUST_PROXY=1"
   Environment="BLOODBOT_ALLOWED_HOSTS=bot.example.com"
   Environment="BLOODBOT_WEBHOOK_SECRET=<hex>"
   ```
   - `bloodbot serve --host 0.0.0.0` refuses to start without auth configured.
3. **Expose HTTPS (choose one):**
   - **Tailscale Serve (recommended — zero open ports):**
     ```bash
     tailscale serve --bg 7777
     tailscale serve status
     ```
   - **Caddy TLS (public domain):** proxy to `127.0.0.1:7777` with `flush_interval -1` so SSE `/api/events` and `/api/agents/status/stream` flush immediately.
4. **Verify iPhone Safari PWA login:**
   - Open the HTTPS URL in iPhone Safari → **Share → Add to Home Screen** → launch **BloodBot**.
   - Sign in with your passphrase (verifies `HttpOnly; SameSite=Lax; Secure` `bb_session` cookie, REST + SSE streams, and Service Worker shell caching without caching `/api/*`).
   - Confirm `GET /api/auth/status` leaks zero hashes/tokens and unauthenticated `GET /api/agents/status` returns `401`.

---

## Step 2 · Mac Companion Pairing (`cl-b69d`)

Pair your primary macOS workstation (and any spare Mac nodes) so remote agents can inspect local workspaces and (where explicitly opted in) control desktop UI without exposing raw SSH keys.

1. **Generate a dedicated companion token file (`chmod 600`):**
   ```bash
   mkdir -p ~/.bloodbot && umask 077
   openssl rand -hex 32 > ~/.bloodbot/companion.token
   ```
2. **Install LaunchAgent via `bloodbot companion-plist`:**
   ```bash
   # Default (workspace file ops + health only):
   bloodbot companion-plist \
     --server https://<machine>.<tailnet>.ts.net \
     --token-file ~/.bloodbot/companion.token \
     > ~/Library/LaunchAgents/com.bloodbot.companion.plist

   # Add --allow-computer-use ONLY on Macs where desktop screenshot/input is desired:
   bloodbot companion-plist \
     --server https://<machine>.<tailnet>.ts.net \
     --token-file ~/.bloodbot/companion.token \
     --allow-computer-use \
     > ~/Library/LaunchAgents/com.bloodbot.companion.plist

   launchctl bootstrap gui/$(id -u) ~/Library/LaunchAgents/com.bloodbot.companion.plist
   ```
3. **Verify end-to-end from Mission Control & MCP:**
   - `user_computer(action="health")` returns `ok: true` with host/uptime metadata.
   - `user_computer(action="list")`, `read`, and `write` succeed inside allowed roots and reject path traversal outside them.
   - `user_computer(action="screenshot")` works on `--allow-computer-use` hosts and is refused on file-only hosts.
   - Mission Control **Settings → Companion** shows connected status and quick actions work.

---

## Step 3 · Dry-Run → Shadow Import

Run `bloodbot` in parallel on a separate DB and port (`7779`) so OpenBot remains untouched during the 48h shadow period.

1. **Inspect dry-run diff first:**
   ```bash
   bloodbot migrate-openbot --dry-run --json > /tmp/bloodbot-dry-run.json
   ```
   Verify expected agent count, skill count, shared table list, and skipped sensitive tables/files.
2. **Import into a fresh shadow DB:**
   ```bash
   bloodbot migrate-openbot --db ~/.bloodbot/shadow.db
   ```
3. **Boot shadow instance on parallel port (`7779`):**
   ```bash
   BLOODBOT_DB=~/.bloodbot/shadow.db bloodbot serve --host 127.0.0.1 --port 7779
   ```
4. **Manually configure secrets & logins (NEVER copy OpenBot vault/cookies):**
   - Add saved site logins (and TOTP 2FA secrets where needed) in Mission Control **Settings → Saved Logins** or via `save_login`.
   - Add any required API keys via **Settings → API Keys** (`save_api_key`) — verify `list_api_keys` returns names only.
   - Verify named browser profiles (`set_browser_profile`) isolate cookies cleanly.

---

## Step 4 · 48-Hour Shadow Window Checks

Run the verification pass at **Hour 0, 12, 24, 36, and 48** and record pass/fail in the table below.

| Checkpoint | Hour 0 | Hour 12 | Hour 24 | Hour 36 | Hour 48 |
|---|---|---|---|---|---|
| **Provider turn parity** (Claude, Codex, Gemini ACP, OpenCode): session resume, live text deltas, tool cards | [ ] | [ ] | [ ] | [ ] | [ ] |
| **Live status SSE** (`/api/agents/status/stream`): `working`/`idle`/`paused` badges, `queued_why`, `open_waits`, `304` ETag | [ ] | [ ] | [ ] | [ ] | [ ] |
| **Cross-chat history** (`Cmd+Shift+F` / `history_search` + `history_read`): keyword, empty recent list, `before_ms` pagination | [ ] | [ ] | [ ] | [ ] | [ ] |
| **Reactive waits & background tasks**: `await_event` wake on mailbox/approval/channel/task, `start_task`, `message_task`, `close_task` | [ ] | [ ] | [ ] | [ ] | [ ] |
| **Scheduled & webhook routines**: `$0` gates, `routine_no_update` (zero noise), `routine_report_failure` (redacted + trace), `/api/routines/:id/runs` | [ ] | [ ] | [ ] | [ ] | [ ] |
| **Security & controls**: `add_agent_folders` approval flow, per-agent skills toggle, browser/TOTP 2FA login without secret echo | [ ] | [ ] | [ ] | [ ] | [ ] |
| **Resource budget**: RSS per active agent, `du -sh ~` well under 150 GB quota, `0` unhandled errors / `0` secret leaks in logs & DB | [ ] | [ ] | [ ] | [ ] | [ ] |

Quick resource & log audit command at each checkpoint:
```bash
ps -o pid,rss,vsz,comm -p $(pgrep -f 'bloodbot serve')
du -sh ~ ~/.bloodbot
curl -fsS -H "Authorization: Bearer $BLOODBOT_API_TOKEN" http://127.0.0.1:7779/api/health
```

---

## Step 5 · Cutover Switch & Instant Rollback

### Cutover (after Hour 48 Go sign-off)
1. Stop shadow server cleanly (`systemctl --user stop bloodbot-shadow` or `SIGINT`), promote `~/.bloodbot/shadow.db` (plus `-wal`/`-shm` after checkpointing `PRAGMA wal_checkpoint(TRUNCATE)`) to `~/.bloodbot/bloodbot.db`.
2. Start primary `bloodbot.service` on port `7777` and point Tailscale Serve (or Caddy) to `127.0.0.1:7777`:
   ```bash
   systemctl --user enable --now bloodbot.service
   tailscale serve --bg 7777
   ```
3. **Pause (do NOT delete) OpenBot Cloud** and keep it on warm standby for **7 days** (stop its scheduled routines so routines do not double-fire).
4. Verify live health, iPhone PWA login, Mac Companion `health`, and one live turn per provider.

### Instant Rollback (< 30 seconds)
If any blocker appears during the first 7 days:
```bash
systemctl --user stop bloodbot.service && tailscale serve --bg <openbot-port>
```
Then re-enable OpenBot Cloud routines. The `~/.bloodbot/bloodbot.db` WAL file stays intact on disk for post-mortem inspection.

---

## Go / No-Go Sign-Off Criteria

Cutover proceeds **only** when every criterion below is green across all 5 shadow checkpoints:

| Gate | Go Criterion | No-Go Trigger |
|---|---|---|
| **Turn Parity** | 100% turn completion across Claude, Codex, Gemini ACP, and OpenCode with session resume | Any provider hangs, drops session ID, or loses streamed tool/text output |
| **Auth & Remote UX** | iPhone PWA + Mac Safari stay authenticated over HTTPS; `401` unauth; `403` cross-origin | Any auth bypass, cookie drop on reload, or SSE stall behind proxy |
| **Companion Parity** | Paired macOS companion nodes pass `health`, `list`/`read`/`write`, and gated `screenshot` | Path escape, token mismatch, or LaunchAgent crash loop |
| **Waits & Routines** | Zero double-wakes, zero silent routine failures, zero noise from `routine_no_update` | Missed wake, duplicate run spawn, or unredacted secret in `bb_routine_runs` |
| **Latency & RAM** | `/api/agents/status` & `/api/history/search` p95 < 10 ms; idle RSS < 30 MB; disk well under 150 GB | Unbounded RSS growth, SQLite `BUSY` errors, or disk pressure |
| **Zero Secret Leaks** | `clot secrets` clean; 0 OpenBot vault/cookie reads; 0 secrets in logs/traces/API responses | Any raw secret, token, cookie, or password hash echoed anywhere |
