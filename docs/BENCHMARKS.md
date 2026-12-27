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
