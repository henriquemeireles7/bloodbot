# Remote Access & Auth (Mac, iPhone & Self-Hosted VPS)

Run `bloodbot` on a Linux VPS or home server and use Mission Control safely from Mac and iPhone over HTTPS with signed `HttpOnly` session cookies and mobile PWA support.

## 1. Generate a Password Hash

Never store plaintext passwords in systemd unit files when a hash works just as easily:

```bash
bloodbot auth-hash 'your-strong-passphrase'
# Output: sha256$<salt_hex>$<hash_hex>
```

You can also configure:

| Environment variable | Purpose |
|---|---|
| `BLOODBOT_PASSWORD_HASH` | Salted SHA-256 hash (`sha256$<salt_hex>$<hash_hex>`) from `bloodbot auth-hash` |
| `BLOODBOT_PASSWORD` | Plaintext password (convenient for quick local tests) |
| `BLOODBOT_API_TOKEN` | Bearer token for CLI/automation (`Authorization: Bearer <token>`) and UI sign-in |
| `BLOODBOT_SESSION_SECRET` | Optional dedicated HMAC-SHA256 key for `bb_session` cookies (otherwise derived from auth config) |
| `BLOODBOT_TRUST_PROXY=1` | Trust `X-Forwarded-Proto: https` and `X-Forwarded-For` behind Tailscale Serve / Caddy / Nginx |
| `BLOODBOT_ALLOWED_HOSTS` | Comma-separated extra hostnames (e.g. `bot.example.com`) for strict Host/Origin CSRF checks |
| `BLOODBOT_SESSION_TTL_SECS` | Session cookie lifetime in seconds (default `604800` = 7 days) |

> **Safety guard:** `bloodbot serve --host 0.0.0.0` (or any non-loopback address) refuses to start unless at least one of `BLOODBOT_PASSWORD_HASH`, `BLOODBOT_PASSWORD`, or `BLOODBOT_API_TOKEN` is set.

## 2. Option A: Tailscale Serve HTTPS (Recommended — Zero Open Ports)

Keep `bloodbot` bound to `127.0.0.1:7777` and let Tailscale terminate automatic HTTPS on your tailnet (`https://<machine>.<tailnet>.ts.net`):

```bash
export BLOODBOT_PASSWORD_HASH="$(bloodbot auth-hash 'your-strong-passphrase')"
export BLOODBOT_TRUST_PROXY=1

bloodbot serve --host 127.0.0.1 --port 7777
```

In another shell (or once on the VPS):

```bash
tailscale serve --bg 7777
tailscale serve status
```

`bloodbot` automatically recognizes `*.ts.net` and Tailscale `100.64.0.0/10` hosts when auth or `BLOODBOT_TRUST_PROXY=1` is enabled while still rejecting cross-origin CSRF requests.

## 3. Option B: Caddy Reverse Proxy (Public Domain HTTPS)

If you expose Mission Control on your own domain (e.g. `bot.example.com`), terminate TLS with Caddy and keep `bloodbot` bound to `127.0.0.1:7777`:

```caddyfile
bot.example.com {
    reverse_proxy 127.0.0.1:7777 {
        flush_interval -1
    }
}
```

(`flush_interval -1` keeps SSE `/api/events` and live streaming immediate.)

Start `bloodbot` with:

```bash
export BLOODBOT_PASSWORD_HASH='sha256$<salt>$<hash>'
export BLOODBOT_TRUST_PROXY=1
export BLOODBOT_ALLOWED_HOSTS='bot.example.com'
bloodbot serve --host 127.0.0.1 --port 7777
```

## 4. systemd User Service Environment

If you installed the background service with `bloodbot service install`, add a systemd drop-in override so updates never overwrite your auth settings:

```bash
mkdir -p ~/.config/systemd/user/bloodbot.service.d
cat <<'EOF' > ~/.config/systemd/user/bloodbot.service.d/remote-auth.conf
[Service]
Environment="BLOODBOT_PASSWORD_HASH=sha256$<salt>$<hash>"
Environment="BLOODBOT_TRUST_PROXY=1"
Environment="BLOODBOT_ALLOWED_HOSTS=bot.example.com"
EOF
chmod 600 ~/.config/systemd/user/bloodbot.service.d/remote-auth.conf
systemctl --user daemon-reload
systemctl --user restart bloodbot.service
```

## 5. iPhone Safari PWA ("Add to Home Screen")

1. Open your HTTPS URL (`https://<machine>.<tailnet>.ts.net` or `https://bot.example.com`) in **Safari** on iPhone.
2. Tap **Share** → **Add to Home Screen** → **Add**.
3. Launch **BloodBot** from your Home Screen.
4. Sign in with your password (iOS Keychain / Safari Password Autofill is supported).
5. BloodBot issues an `HttpOnly; SameSite=Lax; Secure` `bb_session` cookie (valid 7 days) so both REST API calls and live SSE streams work seamlessly in standalone PWA mode. The Service Worker caches only the UI shell and never caches `/api/*`.

## 6. Security Notes

- **Brute-force protection:** Failed logins are rate-limited (10 failures per 5-minute sliding window → HTTP `429 Too Many Requests` with `Retry-After`) and reset immediately on a valid login.
- **Zero secret leaks:** `GET /api/auth/status` returns only `{ auth_required, authenticated, mode, remote_host_hint }` — never passwords, hashes, or tokens.
- **Webhook exemptions:** `GET /api/health`, `/api/auth/*`, `/api/webhooks/*`, and `/api/crm/wake` remain reachable for health checks and HMAC-authenticated webhooks, while all other `/api/*` and SSE routes enforce either `bb_session` cookie or `Authorization: Bearer <token>`.
- **CSRF protection:** Cross-origin browser requests (`Origin` / `Referer` mismatch or `Sec-Fetch-Site: cross-site`) are always rejected with `403 Forbidden`.
