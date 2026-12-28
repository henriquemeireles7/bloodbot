#!/bin/sh
# Enforce Layer 2/3 OSS wall for bloodbot:
# - Zero .github/workflows/
# - bloodbot may ONLY depend on std, approved Blood registry deps, clot.lib, and bloodkit.*
# - package.blood, package.lock, and src/ NEVER depend on bloodspine, getzeny, eddy, stucky,
#   yaptocash, scaly, decisions, or freewill.
set -eu

fail=0

if [ -d ".github/workflows" ]; then
  echo "LAYER WALL VIOLATION: .github/workflows is forbidden" >&2
  fail=1
fi

for forbidden in bloodspine getzeny eddy stucky yaptocash scaly decisions freewill; do
  if grep -Ein "\"$forbidden|/$forbidden|name:[[:space:]]*\"?$forbidden" package.blood package.lock >/dev/null 2>&1; then
    echo "LAYER WALL VIOLATION: package manifest/lock depends on forbidden package '$forbidden'" >&2
    fail=1
  fi
  if grep -REn "^[[:space:]]*(import|use)[[:space:]].*\b$forbidden\b" src/ >/dev/null 2>&1; then
    echo "LAYER WALL VIOLATION: src/ imports forbidden package '$forbidden'" >&2
    fail=1
  fi
done

for pkg in bloodspine getzeny decisions; do
  if grep -REn "\b$pkg\.[A-Za-z_]" src/ >/dev/null 2>&1; then
    echo "LAYER WALL VIOLATION: src/ references forbidden namespace '$pkg.*'" >&2
    fail=1
  fi
done

# Non-test source files must never invoke qualified calls or namespace references to upward apps.
for f in src/*.blood; do
  case "$f" in
    *_tests.blood) continue ;;
  esac
  if grep -En "\b(bloodspine|getzeny|eddy|stucky|yaptocash|scaly|decisions|freewill)\.[A-Za-z_]" "$f" >/dev/null 2>&1; then
    echo "LAYER WALL VIOLATION: $f references forbidden upward namespace" >&2
    fail=1
  fi
done

[ "$fail" -eq 0 ] || exit 1
echo "layer-wall: OK (bloodbot OSS Layer 2/3 wall clean)"
