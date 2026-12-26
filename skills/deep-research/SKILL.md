---
name: deep-research
description: Conduct structured, source-backed technical or product research before making an important build, buy, or architecture decision.
---

# Deep Research

Use this skill when comparing options, evaluating tools, or making a hard-to-reverse decision.

## Process

1. **Frame the decision clearly**
   - State the question, hard constraints (budget, latency, licensing, platform), and what makes an option unacceptable.
   - Define 3–5 weighted evaluation criteria up front so comparisons stay objective.
2. **Gather primary sources**
   - Inspect official docs, source code, benchmarks, issue trackers, and pricing pages directly (e.g., via `bloodbot browser fetch <url>` or `blood-browser` MCP).
   - Separate verified facts (with URLs or file paths) from estimates or assumptions.
3. **Compare concrete candidates**
   - Evaluate 2–4 real alternatives side by side in a compact table against the criteria.
   - Include a "do nothing / keep current setup" baseline when relevant.
4. **Steelman the runner-up**
   - Write the strongest argument against your top recommendation and name what evidence would flip the decision.
5. **Deliver a crisp recommendation**
   - Lead with one clear recommendation in the first paragraph.
   - Follow with the comparison table, key risks, rollback path, and the first concrete step to execute.
   - Save durable findings to memory (`remember`) or a checked-in note so future agents do not repeat the same investigation.
