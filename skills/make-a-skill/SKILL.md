---
name: make-a-skill
description: Create, refine, or consolidate a reusable SKILL.md instruction file with clear triggers, concise steps, and verifiable exit criteria.
---

# Make a Skill

Use this skill when turning a repeatable workflow into a clean `SKILL.md` file under `skills/<name>/SKILL.md` or `~/.bloodbot/skills/<name>/SKILL.md`.

## Anatomy of a Good Skill

1. **YAML Frontmatter**
   - Always start with `---` frontmatter containing:
     - `name`: short lowercase kebab-case identifier matching the folder name.
     - `description`: one concise sentence explaining both *what* the skill does and *when* to activate it (and when not to).
2. **Actionable Steps**
   - Write concrete, ordered steps with exact commands, inputs, and decision points.
   - Keep instructions brief enough to fit cleanly in an agent's context window.
3. **Clear Exit Criteria**
   - Define what "done" looks like and how the agent verifies its own work.
4. **Zero Leakage**
   - Never embed secrets, API keys, credentials, or private personal data in a shared skill.
5. **Verify Discovery**
   - Run `bloodbot skills list` and `bloodbot skills show <name>` to confirm the skill is discovered, parsed cleanly, and renders properly in the agent prompt catalog.
