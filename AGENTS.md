# Repository Rules (`bloodbot`)

This repository uses **direct-to-`main` serialized landing via `clot`** (formerly `bloodgate`). **Never open GitHub Pull Requests** here.

## Workflow (Mandatory for All Agents)
1. **Install hooks once per clone:** `clot hooks install .`
   - `pre-commit` runs `clot hooks run pre-commit`
   - `prepare-commit-msg` adds the `Task:` trailer of the job in hand (`$CLOT_TASK`, or `git config clot.taskCmd` set once per clone; never commit board commands)
   - `commit-msg` enforces Conventional Commits (`feat:`, `fix:`, `perf:`, `refactor:`, `docs:`, `test:`, `chore:`, `ci:`) plus required trailers: `Task:`, `Why:`, `Verified:`, `Unchecked:`
   - `pre-push` runs `clot check . --changed origin/main` and `clot gate .`
2. **Work in an isolated worktree (never edit dirty `main` directly):**
   ```sh
   clot wt open --name <slug>
   ```
3. **Gate locally before committing:**
   ```sh
   clot check . --strict
   clot secrets .
   clot gate .
   ```
   All configured steps (`blood-check`, `blood-test` with `min_tests` floor, `bandage`, `clot-check`, `build`) must pass with 0 errors.
4. **Speed rounds before landing:**
   - Every build/fix runs at least 2 measured speed rounds (measure -> fix hottest bottleneck -> re-measure, twice) using `bun tools/bench.ts`.
   - Every numbered release runs 5 measured speed rounds + `ten-rounds` hardening.
5. **Land directly on `main` (NO PRs):**
   ```sh
   clot land .
   clot wt finish <worktree-path>
   ```
   Or queue it with `clot submit`. `land`, `train`, and `submit` refuse commits that break commit rules, even ones made with `--no-verify`.
   `clot land` fetches `origin/main`, refuses red `main` (unless `--allow-red` for a fix-forward), rebases cleanly, runs `clot gate` with cached SHA-256 receipts, acquires the local `flock` slot, re-verifies if `main` moved, and pushes fast-forward only.
6. **Hard safety lines:**
   - Never weaken a check, test, or `min_tests` floor to pass.
   - Never force-push or rewrite `main`.
   - Never commit secrets, tokens, or private company/personal data.
