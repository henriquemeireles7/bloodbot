# Providers

BloodBot runs your agents on the AI tools you already pay for. It starts the
provider's own command-line tool (CLI) for each turn, signed in with your
normal account, so there are no API keys to paste and no extra bill.

| Provider | Plan you need | Install (macOS) | Install (Linux) | Sign in once |
|---|---|---|---|---|
| **Claude** | Claude Pro or Max | `brew install --cask claude-code` | `curl -fsSL https://claude.ai/install.sh \| bash` | `claude auth login` |
| **Codex** | ChatGPT Plus, Pro or Team | `brew install --cask codex` | `npm install -g @openai/codex` | `codex login` |
| **Gemini** | A Google account | `brew install gemini-cli` | `npm install -g @google/gemini-cli` | run `gemini` and pick "Login with Google" |
| **OpenCode** | None for its free models | `brew install opencode` | `curl -fsSL https://opencode.ai/install \| bash` | optional: `opencode auth login` |

The **Connect a provider** step in onboarding shows the same commands, plus
whether each tool is installed, its version and whether you are signed in.
Press **Check again** after you install or sign in.

## How BloodBot finds each tool

In this order:

1. An override: `BLOODBOT_CLAUDE_BIN`, `BLOODBOT_CODEX_BIN`,
   `BLOODBOT_GEMINI_BIN` or `BLOODBOT_OPENCODE_BIN` set to the full path.
2. Your `PATH`.
3. Common install folders: Homebrew, `/usr/local/bin`, `~/.local/bin`,
   `~/.bun/bin`, `~/.npm-global/bin`, `~/.volta/bin` and `~/.opencode/bin`.
4. Tools that OpenBot already installed on this computer.
5. Codex only: the copy inside the ChatGPT app for Mac
   (`ChatGPT.app/Contents/Resources/codex-cli`), so ChatGPT alone is enough.

The version on the card comes from the install folder (for example
`Caskroom/claude-code/2.1.193` or a `package.json`), so checking providers
does not start every tool. Only when that fails does BloodBot run
`<tool> --version`, and it remembers the answer.

## What each provider does in BloodBot

| | Claude | Codex | Gemini | OpenCode |
|---|---|---|---|---|
| Live reply text | ✓ | ✓ | ✓ | ✓ |
| Live tool cards | ✓ | ✓ | ✓ | ✓ |
| Chat keeps its memory (session resume) | ✓ | ✓ | ✓ | ✓ |
| BloodBot tools (MCP: board, memory, tables, browser) | ✓ | ✓ | ✓ | ✓ |
| Model picker | built-in list | built-in list | built-in list | live list from `opencode models` |

What runs under the hood, for each turn:

- **Claude:** `claude -p --output-format stream-json`, with `--resume <session>`
  for the next message, `--append-system-prompt` for the agent's instructions
  and `--mcp-config` for BloodBot's tools.
- **Codex:** `codex exec --json`, then `codex exec resume <session>`. The
  instructions go with the first message only, and a lost session is replaced
  by a new one. BloodBot's tools go in as `-c mcp_servers.<name>...` settings,
  approved ahead (`codex exec` cannot ask); their secret env values travel
  only in the environment, never on the command line.
- **Gemini:** `gemini -o stream-json`, then `--resume <session>`. If Gemini
  lost the old session, BloodBot starts a new one by itself instead of
  failing the message. The agent's instructions go with the first message
  only, because the session keeps them. BloodBot's tools go in through
  `<agent folder>/.gemini/settings.json` (Gemini reads MCP servers only from
  settings files). That file holds only `${BLOODBOT_MCP_...}` placeholders;
  the real commands and secret values are filled in from the environment of
  that one turn. BloodBot never edits `~/.gemini/settings.json` or a settings
  file you wrote yourself: if the agent's folder is your home folder or already
  has your own `.gemini/settings.json`, that agent runs without BloodBot's
  tools. If only Antigravity is installed, BloodBot talks to it over ACP
  (`antigravity acp`) instead. BloodBot's tools go in with the ACP session
  (`mcpServers`), so no file is written. When Antigravity asks before a tool
  runs, BloodBot answers by itself: "allow once" for BloodBot's own tools,
  "reject" for anything else (shell, file edits), so a turn never hangs
  waiting for a click nobody can make. Later messages in the same chat load
  the old session (`session/load`) and send only the new message, since the
  session already has the agent's instructions. The old chat that
  Antigravity replays while loading is left out of the new reply. If loading
  fails (for example, Antigravity has no saved sign-in type, or the session
  is gone), BloodBot starts a new session with the instructions instead.
- **OpenCode:** `opencode run --format json`, then `-s <session>`.
  Works with OpenCode 1.x and 2.x. OpenCode sends each tool and each block of text once it is
  finished, so a tool card can appear already done. Like Gemini, the
  instructions go with the first message only, and a lost session is
  replaced by a new one. BloodBot's tools go in through `OPENCODE_CONFIG_CONTENT`
  (nothing is written to your OpenCode folders); on 2.x the turn also uses
  `--standalone`, because its background service ignores that setting. The model
  list is kept for 10 minutes; if `opencode models` fails, the last good
  list is kept for one more minute instead of asking again on every open.

## Permissions

Every provider runs in its normal non-interactive mode. BloodBot does not
turn on "skip all permissions" or "yolo" flags. Tools that would need you to
say yes (for example running shell commands in Gemini) are not available to
the agent unless you allow them in that provider's own settings.

Gemini refuses to run in a folder it has not been told to trust. BloodBot
marks the agent's own work folder as trusted for that one run.

## Troubleshooting

| What you see | Why | What to do |
|---|---|---|
| "subscription cli not found" | The tool is not installed or not on `PATH`. | Install it, or set the `BLOODBOT_*_BIN` override and restart with `bloodbot service restart`. |
| The card says "not signed in" | The tool has no saved login. | Run the sign-in command from the table once in a terminal. |
| Gemini says the quota is used up | Free Google accounts have a daily limit. | Wait for the reset, or use a paid Google plan. |
| OpenCode: no models in the picker | `opencode models` failed on this computer. | Run `opencode models` in a terminal to see its error. |
| A reply never arrives | The provider is still working or stuck. | Press **■ Stop**. It ends the provider process too. |

## In-app install, sign-in & trusted auth checks

You do not need to open a terminal to connect a provider:

- **Install from the app:** click **Install** on any missing provider card in
  **Connect providers**. BloodBot runs the whitelisted installer for your OS
  (Homebrew on macOS when available, official script or `npm` on Linux), shows
  live sanitized progress, and refreshes the card when finished.
- **Sign in from the app:** click **Sign in** to launch the CLI's own login
  flow in the background. When the CLI outputs a sign-in URL or one-time device
  code, BloodBot shows an **Open sign-in page** button and a copyable code box
  right on the card. Secrets and tokens are always redacted from logs.
- **Trusted auth checks:** BloodBot checks real login status (`claude auth
  status`, `codex login status`, Gemini credential files, and `opencode auth
  list`) instead of guessing from folder presence. Results are cached for 60 s
  and refreshed immediately after sign-in or **Check again** (`?refresh=1`).

## Cross-provider backup models (quota failover)

In **Agents**, add up to 5 backup models to any agent:

- Same-provider backup: `sonnet`, `opus`, `o3`
- Cross-provider backup: `codex:gpt-5`, `gemini:gemini-2.5-pro`,
  `opencode:opencode/big-pickle`, `acp:goose`

When a turn hits a usage limit, rate limit, missing CLI, or (across providers)
an expired login, BloodBot automatically tries each backup in order, streams a
status notice into chat, passes concise recent conversation context if switching
providers, records usage under the backup that actually answered, and preserves
the primary provider's session ID for when your main plan resets.

## General ACP providers

Any CLI that speaks the Agent Client Protocol (ACP) over stdio can be connected
from **Connect providers -> + Add ACP provider** or via `bloodbot providers
acp-add --id <slug> --label <name> --command <bin> --args "<args>"`. Registered
ACP adapters appear as `acp:<slug>` providers with live token/tool streaming,
session resume (`session/load`), and BloodBot's MCP tools.
