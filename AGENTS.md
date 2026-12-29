# Agent Contract (`bloodbot`)

Read [`skills/bloodbot/SKILL.md`](skills/bloodbot/SKILL.md) first for safe read-only diagnostics, offline `mock` verification, MCP discovery, and vault/migration boundaries. For human contributor guidelines and fork PR workflow, see [CONTRIBUTING.md](CONTRIBUTING.md).

## Build & Verify Commands

Toolchain: Blood version pinned in [`blood-toolchain.toml`](blood-toolchain.toml) + Clang 16+.

```sh
blood pkg fetch
blood check
blood test
blood build -o build/bloodbot
./build/bloodbot doctor --json
```

When `clot` is installed, run static hygiene and secret gates before submitting changes:

```sh
clot check . --strict --format json
clot secrets . --format json
```

## Non-Negotiable Invariants

1. **Layer 2 boundaries.** `bloodbot` sits on `bloodkit` and `clot.lib` (`Apache-2.0`). Never import higher-layer apps or copy-paste lower-layer HTTP/SQLite/vault primitives.
2. **Never weaken checks to pass.** Do not skip tests, lower `min_tests` floors, or silence security/lint rules.
3. **Zero secret or personal-path leaks.** Never log or echo raw vault values, tokens, cookies, or password hashes; never hardcode personal home directories or private host paths in source, tests, or docs.
4. **Fail-closed security boundaries.** Keep `Host`/`Origin` CSRF/DNS-rebinding checks, remote auth requirements (`--host 0.0.0.0` requires auth), symlink-escape checks, and OpenBot migration secret exclusions strictly enforced.
5. **Deterministic `--json` & exit contracts.** Keep `--json` stdout pure single-document JSON (incidental logs on stderr), preserve `--dry-run` read-only previews, and keep `mcp-bridge` `tools/list` aligned with docs.

## Pull Requests & Commits

- Use Conventional Commits (`feat:`, `fix:`, `perf:`, `refactor:`, `docs:`, `test:`, `chore:`).
- Add a regression test for every bug fix and verify CLI/HTTP changes against a temporary `--db` path.
- Submit Pull Requests from a fork branch; never rewrite shared `main` history.
