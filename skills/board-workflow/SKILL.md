---
name: board-workflow
description: Coordinate multi-agent work on the unified BloodBot work board with atomic claims, structured proofs, outcomes, and zero duplicate effort.
---

# Board Workflow

Use this skill to keep every agent coordinated on one shared work board instead of scattering status in chat messages.

## Core Rules

1. **Query before acting**
   - Check active work and past lessons before opening a new task:
     - `bloodbot board pulse`
     - `bloodbot board search "<keywords>"`
     - `bloodbot board list --status in_progress`
2. **One unit of work per task**
   - Open a task with a clear title, owner, project, priority, tags, `why`, and `proof_plan`:
     - `bloodbot board open --title "..." --project app --tags code,backend --why "..." --proof-plan "..."`
   - Break large work into child tasks linked with `--parent <parent_id>` and inspect with `bloodbot board tree <root_id>`.
3. **Claim before editing**
   - Claim an explicit task (`bloodbot board claim <id> --owner <agent>`) or grab the highest-priority open task (`bloodbot board next --owner <agent>`).
   - Check WIP limits with `bloodbot board gate --owner <agent>` before claiming extra work.
4. **Close with real evidence**
   - Every closed task must record:
     - `--result`: concrete outcome
     - `--proof-ref`: commit SHA, URL, file path, or test command output
     - `--what-changed`: concise summary of changes
     - `--unchecked`: anything not verified (write `none` only if completely verified)
     - `--lesson`: one takeaway future agents can search for
5. **Append real outcomes later**
   - When post-release metrics arrive (latency, error rate, conversions), log them with `bloodbot board outcome <id> --metric <name> --value <num> --notes "..."`.
