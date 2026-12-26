---
name: look-like-a-user
description: Inspect a real running app or page from a first-time user's point of view on desktop and mobile before shipping.
---

# Look Like a User

Use this skill whenever a UI, landing page, onboarding flow, or CLI workflow changes and must be verified through real usage rather than tests alone.

## Checklist

1. **Start cold like a first-time user**
   - Open the real running app or URL (via `blood-browser` or a live browser session), not just mocked HTML.
   - Walk through the primary task from entry to completion without relying on insider knowledge.
2. **Check both viewports**
   - Inspect desktop (e.g., 1440x900) and mobile (e.g., 390x844).
   - Look for clipped text, horizontal overflow, overlapping controls, unreadable contrast, or buried primary actions.
3. **Test failure and empty states**
   - Submit empty or invalid input, refresh mid-flow, and check zero-data views.
   - Verify error messages explain what happened and what the user can do next.
4. **Audit visual hierarchy and copy**
   - Each screen should have one clear focal element and obvious next step.
   - Cut redundant labels, jargon, and dead controls.
5. **Fix the highest-impact issues first**
   - Rank defects by severity: broken flow > confusing UX > visual polish.
   - Repair root causes in shared layout/components, re-verify on the live app, and note anything left unchecked.
