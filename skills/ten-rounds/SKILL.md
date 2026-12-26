---
name: ten-rounds
description: Optimize working code, workflows, or prompts in focused bottleneck-first rounds covering bugs, security, complexity, edge states, and speed.
---

# Ten Rounds

Use this skill to systematically harden and speed up an existing feature, service, or workflow until improvements plateau.

## Round Order (Bottleneck-First)

Run up to 10 short, measurable rounds. Stop early when two consecutive rounds produce no material win.

1. **Correctness & Silent Failures** — Audit error handling, unchecked returns, boundary conditions, race conditions, and partial failures.
2. **Security & Trust Boundaries** — Validate inputs, path traversal, shell quoting, SQL parameterization, auth checks, and secret handling.
3. **State & Edge Cases** — Test empty inputs, huge inputs, duplicate calls, retries, crashes mid-write, and stale state.
4. **Latency & Hot Paths** — Profile the slowest operation; eliminate N+1 queries, redundant parsing, and serial waits.
5. **Memory & Allocations** — Reduce copies, large temporary buffers, and unbounded caches or logs.
6. **Simplification** — Collapse duplicate branches, dead code, and tangled control flow into clear primitives.
7. **Observability & Debuggability** — Ensure errors carry actionable context (what failed, why, how to fix) and traces cover key spans.
8. **Ergonomics & CLI/API Contracts** — Verify `--help`, `--json`, `--dry-run`, exit codes, and consistent field names.
9. **Test Coverage & Determinism** — Add fast, deterministic tests for every edge case uncovered in rounds 1–8.
10. **Final Verification & Summary** — Re-run the full check/test suite and summarize before/after measurements.

## Rules

- Measure before and after each round.
- Keep each round's diff reviewable and green before starting the next.
- Never trade away correctness or safety for a micro-optimization.
