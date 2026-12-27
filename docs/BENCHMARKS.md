# Benchmarks

How fast, small and light `bloodbot` is, and what each speed round changed.
Measure on one machine, one change at a time, old and new runs interleaved.

Machines:

- **Linux**: 8-core x86-64 server, Blood 0.0.23.
- **Mac**: Apple silicon laptop (macOS, arm64), Blood 0.0.23.

## Build flags (round 1)

Cold builds of `bloodbot.main` on Linux. "Cold" means no cached objects for this tree.

| Flags | Cold build | Binary |
|---|---|---|
| default (`--release`) | 52.6 s | 7.21 MB |
| `--dev` | 12.2 s | 16.29 MB |
| `--opt 1` | 57.6 s | 7.07 MB |
| `--opt s` | 38.0 s | 5.94 MB |
| **`--opt z`** | **30.1 s** | **5.40 MB** |
| `--lto full` | 58.3 s | 7.08 MB |
| `--opt z --lto full` | 56.8 s | 5.39 MB |
| `--opt s --lto full` | 68.9 s | 5.93 MB |

A rebuild with nothing changed takes about 5.5 s.

On the Mac the release binary shrinks from 6.69 MB to 4.82 MB with `--opt z` (-28%).

**Pick:** releases use `--release --opt z`. That is in `tools/release.ts` (`BUILD_FLAGS`). Full LTO saves only 10 KB more and doubles the build time.

## Where the size goes

Linux x86-64, `--opt z`, after Antigravity resume (2a60f13): 6.03 MB. Measured with a `--symbols` build and `nm -S`.

| Part | Size | What it is |
|---|---|---|
| bsqlite | 2.61 MB | The built-in SQLite engine (SQL parser, JSON, full-text search, window functions) |
| BloodBot's own code | 0.93 MB | Commands, server, providers, MCP bridge |
| Blood standard library | 0.75 MB | Runtime, files, JSON, crypto |
| Text in the binary | about 0.94 MB | Messages, SQL, and the web UI (0.25 MB) |
| Crash tracing (`.blood_blame`) | 0.25 MB | Added by the compiler; it has no switch to drop it |

Checked and not worth it: the same text stored twice comes to 5 KB, and squeezing spaces out of the web UI saves 18 to 27 KB (under 0.5%). The way to cut a lot is in bsqlite, not in BloodBot.

For quick local edits, use `blood build --dev`. It builds about 4x faster than a release build.

## Runtime: memory and CPU (round 2)

Each binary serves its own empty home. The test sends 400 requests to each of `/api/health`, `/api/agents`, `/api/pulse`, `/app.js` and `/`, so 2000 requests in all.

| Build | RSS after load | CPU for 2000 requests | Idle CPU (10 s) |
|---|---|---|---|
| Linux `--release` | 12.4 MB | 310 ms | 0 |
| Linux `--opt s` | 11.3 MB | 460 ms | 0 |
| **Linux `--opt z`** | **10.7 MB** | **320 ms** | **0** |
| Mac `--release` | 7.5 MB | 40 ms / 900 req | 0 |
| **Mac `--opt z`** | **6.5 MB** | **40 ms / 900 req** | **0** |

On the Mac, the figures are three interleaved runs, which all agreed. CPU time is the same for both builds.

Typical response times with `--opt z` on Linux (p50):

| Path | Time |
|---|---|
| `/api/health` | 0.14 ms |
| `/api/agents` | 0.14 ms |
| `/api/pulse` | 0.29 ms |
| `/` | 0.38 ms |
| `/app.js` | 0.85 ms |

Where the memory goes on Linux (`/proc/PID/smaps_rollup`, `--opt z`):

- **About 5.1 MB**: the program itself, fully loaded into memory.
- **About 1.8 MB**: heap and other private memory.
- **About 2.2 MB**: shared system libraries.

So on Linux a smaller binary means less memory, one for one. macOS loads only the parts of the program it uses, which is why Mac RSS is lower.

## Web UI reloads (round 3)

The server loads the UI files once at startup and keeps them in memory. Each one now gets an `ETag`, a short fingerprint of the file. When a browser reloads and already has a file, it sends that fingerprint back (`If-None-Match`) and gets `304 Not Modified` with an empty body instead of the whole file.

| Reload of all 5 UI files | Before | After |
|---|---|---|
| Body bytes sent | 101,279 | 0 |
| Header bytes sent | ~2,100 | ~2,100 |

Server CPU per request is the same either way: the time goes into opening and closing the connection, not into copying the file.

## Service and app (earlier rounds)

| Action | Before | After |
|---|---|---|
| `bloodbot service restart` (Mac) | 256 ms | 49 ms |
| `bloodbot service status` (Mac) | 13 ms | 8 ms |
| `bloodbot app install` again (Mac) | 280 ms | 30 ms |
| `bloodbot app install`, first time (Mac) | 270 ms | 240 ms |
| Release archive (Linux, gzip) | — | 3.33 MB |

## How to run these again

```sh
# build sizes and times
for f in "--release" "--release --opt z" "--dev"; do
  /usr/bin/time -f "%e s" blood build $f -o /tmp/bb-test && ls -l /tmp/bb-test
done

# a revalidated reload: expect 304 and 0 bytes
et=$(curl -s -D - -o /dev/null http://127.0.0.1:7777/app.js | grep -i '^etag' | cut -d' ' -f2- | tr -d '\r')
curl -s -o /dev/null -w '%{http_code} %{size_download}\n' -H "If-None-Match: $et" http://127.0.0.1:7777/app.js
```

## Cold start, memory per agent and dispatch (round 4)

`bun tools/bench.ts --bin ./bloodbot` measures these numbers. It uses a throwaway home folder and the built-in `mock` provider, so the results are bloodbot's own overhead and leave out model time.

| Measure | Mac | Linux (busy) |
|---|---|---|
| Cold start, launch to first `/api/health` reply (p50 of 5) | 3.0 ms | 7.3 ms |
| Memory, idle | 6.4 MB | 9.0 MB |
| Memory after 101 agents and 150 turns | 11.7 MB | 11.4 MB |
| Memory per extra agent | 8 to 39 KB | 7 to 8 KB |
| Turn dispatch, synchronous, p50 / p95 | 2.6 / 4.2 ms | 9.4 / 29 ms |
| Server CPU per turn | 1 ms | 1.3 to 3.7 ms |
| Background run start, p50 / p95 | 9 / 42 ms | 19 to 67 / 114 to 420 ms |

The Linux runs shared the machine with other builds (load average about 10 on 8 cores), so its wall-clock numbers jump between runs. Server CPU per turn is the steadier figure.

A separate run of 400 turns in a row on Linux kept a flat p50 of about 1.5 to 2 ms per 50 turns. The SQLite write-ahead log stayed near 3.5 MB, so the database does not slow down as chats grow.

**North star estimate:** at about 6.4 MB idle plus tens of KB per agent, one GB holds thousands of idle agents on bloodbot's side. The real limit is the provider CLIs that run during turns, one process per active turn.

## Work per chat turn (round 5)

Linux x86-64, `--release --opt z`, mock provider, 50 turns, counted with
`strace -f -c` (counts do not depend on machine load, unlike timings).
The machine had 64 skills in `~/.bloodbot/skills` plus 6 in the repo.

| Per turn | Before | After |
|---|---|---|
| System calls | 338 | 123 |
| Files opened | 78 | 4 |
| `read` calls | 72 | 2.5 |
| Server CPU (3 interleaved runs, 300 turns) | 6.2 to 8.9 ms | 5.1 to 7.8 ms |

- **What changed:** every chat turn used to re-read every `SKILL.md` to build
  the skills list. The server now keeps that list and rebuilds it only when a
  skill folder changes, a skill route is called, or 30 s pass. Async runs read
  only skill headers instead of whole skill files.
- **Database writes:** a turn makes 2 commits and writes 18 pages (about
  74 KB of WAL). That is close to the floor for this schema (random text ids
  touch one index page each), so it stays as is.
- **Long threads:** at 500 turns in one thread, reads and writes per turn stay
  flat (pread 19 per turn, fdatasync 2 per turn).
