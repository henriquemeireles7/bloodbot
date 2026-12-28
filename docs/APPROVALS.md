# Approvals and unattended work

Bloodbot checks its built-in MCP bridge and direct API tools before dispatch. The check uses the default space and the run that started the bridge. A tool cannot choose a different space or declare itself interactive in its arguments. Provider-native commands and independently configured external MCP servers still use their own permission controls.

## Choose a policy

- **Ask** lets known local reads proceed. Other calls need a decision.
- **Auto** uses local risk rules. It asks for consequential actions and medium or high risk commands. It does not consult a second model.
- **Never ask** allows ordinary calls. Explicit blocks and per-transaction prompts still apply.

The away setting can be stricter than the interactive setting. Unidentified callers, scheduled jobs and subagents use the conservative path. Pending unattended cards expire after 30 minutes by default, including cards in a chat. Set a positive duration in milliseconds with `BLOODBOT_UNATTENDED_APPROVAL_EXPIRE_MS` to change it.

A block takes precedence over every other rule. When a tool needs approval, review its card. The same bridge can retry the identical call after approval, once. Changes to arguments, including formatting, require a new review. A new session cannot redeem an old card. Denial, expiry and policy lookup failure leave the call unexecuted. Asking a question and previewing a rule do not themselves grant permission.

## Check a rule before saving it

Use `POST /api/approvals/preview` with a sample action. This example evaluates a website read without contacting the site.

```json
{"tool":"web_fetch","site":"https://docs.example.com","is_away":true}
```

Use `GET /api/approvals/policy` and `GET /api/approvals/rules` to inspect saved settings. Site grants use registrable domains. Two customers on a shared public suffix such as github.io remain separate. Use ASCII or Punycode hostnames. The binary includes a Public Suffix List snapshot from the Debian publicsuffix package dated 2026-01-29, plus additional hosting boundaries. To refresh, obtain the [upstream list](https://publicsuffix.org/list/public_suffix_list.dat), run `bun tools/gen-approval-suffixes.ts /path/to/public_suffix_list.dat`, review the diff and rerun the policy tests.

## Scheduled jobs

`POST /api/routines` accepts `exec_mode` (`in_chat` or `alongside`), `thread_id`, `ends_at_ms`, `only_contains` and `field_filters_json`. The latter is a JSON object encoded as a string. Invalid filters reject the save. An in-chat job waits up to five minutes for an active turn, then queues one handoff. A board gate with no available work skips the wake.

Saved check scripts run as local shell commands. Enable them only for trusted scripts. Mission Control requires `BLOODBOT_ALLOW_ROUTINE_SCRIPTS=1`. A successful check that prints `QUIET_SKIP` suppresses the model turn. HTTP-created shell gates remain disabled.

## Optional provider proxy

Configure `BLOODBOT_CREDENTIAL_PROXY_URL` on the host. A scoped agent token can be supplied through `BLOODBOT_CREDENTIAL_PROXY_TOKEN` or `ONECLI_AGENT_TOKEN`. Never put credentials in the repository. The CLI and ACP launch paths refuse a configured proxy that fails validation or the startup probe. The child receives proxy environment variables, so use only a scoped token. The proxy relies on client support for those variables and does not provide network isolation.
