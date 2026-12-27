# Getting started

From nothing to your first chat in about five minutes. You need a Mac with
Apple silicon or a Linux PC (x86-64), and a plan with at least one AI
provider (Claude, ChatGPT, Google, or none at all with OpenCode's free
models). BloodBot never asks for an API key: it drives the provider's own
command-line tool, signed in with your normal account.

## 1. Install

```sh
curl -fsSL https://raw.githubusercontent.com/henriquemeireles7/bloodbot/main/install.sh | sh
```

While the repo is private, use the signed-in GitHub CLI instead:

```sh
gh api repos/henriquemeireles7/bloodbot/contents/install.sh -H 'Accept: application/vnd.github.raw' | sh
```

The script checks the download against `SHA256SUMS`, puts `bloodbot` in
`~/.local/bin`, starts the background server and adds the app:

| | macOS | Linux |
|---|---|---|
| Background server | launchd agent `dev.bloodbot.serve` | systemd user service |
| App | `~/Applications/BloodBot.app` | app-menu entry "BloodBot" |
| Data | `~/.bloodbot` | `~/.bloodbot` |

Open it with the app, or run `bloodbot open`. Mission Control lives at
<http://127.0.0.1:7777> and only answers on this computer.

> **macOS note:** the app is not notarized yet. If macOS blocks it the first
> time, right-click `BloodBot.app` and choose **Open**. If the window shows an
> old page after an update, press **Cmd+R** once.

## 2. Onboarding

The first time you open BloodBot, a short setup walks you through it:

1. **Welcome.** If OpenBot is on this computer, you also see what it found
   there (agents, skills, tables).
2. **Import from OpenBot** (optional). You see a preview first, pick which
   provider the imported agents should use, then import. It copies agents,
   skills and shared tables. It never reads vaults, cookies, tokens or
   secrets. You can run it again later from Mission Control (**Migrate**).
3. **Connect a provider.** Each card shows whether the tool is installed,
   its version and whether you are signed in, with the exact command to
   install it and to sign in. See [PROVIDERS.md](PROVIDERS.md).
4. **Create your first agent.** Give it a name, pick a provider and a model,
   and choose the folder it may work in.

Then you land in the chat.

## 3. Chat

- Replies and tool cards stream in while the agent works.
- Each chat remembers its conversation: the next message continues the same
  provider session.
- **Stop** ends the turn and the provider process. Typing while it works
  **steers** the running turn.
- You can attach files, and agents can send files back.

## 4. Everyday commands

```sh
bloodbot open            # open the app window
bloodbot doctor          # which providers are installed and signed in
bloodbot service status  # is the background server running?
bloodbot update          # move to the newest release (--check only looks)
bloodbot chat <agent> "message"   # one turn from the terminal
```

## Windows

Not supported yet. A native Windows build is being explored; until then,
BloodBot has not been tested on Windows or WSL.

## Build from source

You need Blood 0.0.23 and Clang 16 or newer.

```sh
git clone https://github.com/henriquemeireles7/bloodbot.git
cd bloodbot
blood pkg fetch
blood test
blood build --release --opt z
./bloodbot serve
```

## When something is off

| What you see | What to do |
|---|---|
| A provider card says "not installed" | Install it with the command on the card, then press **Check again**. |
| "Not signed in" | Run the sign-in command on the card in a terminal once. |
| The page does not load | `bloodbot service status`, then `bloodbot service restart`. |
| A Gemini chat lost its memory | Gemini could not find the old session (for example after its own cache was cleared). BloodBot starts a fresh session by itself; older messages stay in the chat but the model no longer sees them. |
