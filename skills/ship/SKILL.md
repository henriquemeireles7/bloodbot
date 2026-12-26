---
name: ship
description: Deliver a code change from working tree to verified, merged commit with tests, two speed passes, and clean handoff.
---

# Ship

Use this skill whenever a task ends in code changes, a bug fix, or a release.

## Workflow

1. **Isolate your change**
   - Work on a dedicated branch or clean worktree.
   - Open or claim the matching work board task (`bloodbot board open` / `bloodbot board claim`) so every commit has a `Task: <id>` trailer.
2. **Make the smallest complete fix**
   - Prefer extending an existing module over inventing a parallel helper.
   - Keep files cohesive, well-typed, and free of unused code or debug output.
3. **Verify correctness first**
   - Run the project's typechecker, linter, and unit/integration test suite.
   - Add a regression test for every bug you fixed.
   - Never weaken a test or skip a check to make a build green.
4. **Two speed passes before landing**
   - Pass 1: Measure latency, allocations, or I/O on the changed path. Remove the biggest bottleneck (caching, fewer round-trips, smaller payloads, avoiding unnecessary clones). Re-measure.
   - Pass 2: Repeat once on the next largest bottleneck and record before/after numbers in the task's `--speed` note.
5. **Commit cleanly with trailers**
   - Include `Task: <id>`, `Why:`, `Verified:`, and `Unchecked:` in the commit message.
6. **Close the board task**
   - Run `bloodbot board done <id> --result ... --proof-ref <commit-sha> --what-changed ... --unchecked ... --lesson ... --speed ...`.
   - Confirm the target branch remains green after landing.
