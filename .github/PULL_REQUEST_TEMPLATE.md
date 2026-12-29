## What & Why

<!-- Describe the problem solved, design choice, and user-facing impact. -->

## Verification Commands Run

```sh
blood check
blood test
blood build -o build/bloodbot
./build/bloodbot doctor --json
clot check . --strict --format json
clot secrets . --format json
```

<!-- Paste concise pass/fail results or note any additional test commands run. -->

## Checklist

- [ ] Added or updated a focused regression test (and verified CLI/HTTP changes against a temp `--db`)
- [ ] `blood check` and `blood test` pass cleanly
- [ ] `clot check . --strict` and `clot secrets .` pass with zero new suppressions
- [ ] Zero local home paths, secrets, vault keys, private repo links, or build artifacts included
- [ ] Updated relevant docs (`README.md`, `docs/`, or `skills/bloodbot/SKILL.md`) if CLI flags or MCP tools changed
