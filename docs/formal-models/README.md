# Formal models

Short TLA+ specs for four small state machines in `bloodbot`. Each spec is a
design reference. A Blood test mirrors its invariants against the real code, and
`blood test` runs that test.

| Spec | What it models | Invariants / properties | Code | Mirror test |
|---|---|---|---|---|
| `run-lease.tla` | Each run has one lease owner, guarded by fence tokens. Steps are checkpointed, the lease is handed off on drain, and completion is final. | `SingleActiveOwner`, `StaleFenceRejected`, `FenceMonotonic`, `CheckpointMonotonic`, `CompletedIsFinal` | `rel_next_lease`, `acquire_run_lease`, `checkpoint_run_step`, `handoff_run_on_drain`, `complete_run_lease` (`src/run_reliability.blood`) | `run-lease mirror` (`src/run_reliability_tests.blood`) |
| `run-lifecycle.tla` | Run status during a graceful drain. A run started while draining is queued. Handoff happens only at a step boundary with pending work. A queued run is claimed atomically once the drain ends. | `DrainEndsAtDeadline`, `NoStartWhileDraining`, `ResumeOnlyAfterDrain`, `HandoffOnlyAtBoundary`, `TerminalAbsorbing` | `start_async_run` (`src/worker.blood`); `begin_graceful_drain`, `clear_graceful_drain`, `wrk_rel_step`, `claim_queued_run`, `resume_queued_runs` (`src/run_reliability.blood`) | `run-lifecycle mirror`, `worker step boundary` |
| `routine-tick.tla` | Routine timer: missed ticks share one pending slot, a run is flagged late at 15 minutes or more, and the routine is retired after its end date. | `CoalesceBounded`, `LateRunSoundness`, `RetiredNeverFires` | `coalesce_routine_tick`, `clear_pending_routine_tick`, `evaluate_late_run`, `evaluate_end_date` (`src/routine_filters.blood`) | `routine-tick mirror` |
| `screen-lease.tla` | Human takeover of a shared screen against bot leases, with a 30-minute awake hold. | `HumanExclusive`, `WaitingBlocksBots`, `AwakeHoldBounded`, `BotActiveHasOwner` | `request_human_takeover`, `acquire_human_screen_lease`, `acquire_bot_screen_lease`, `assert_bot_screen_allowed` (`src/computer_control.blood`) | `screen-lease mirror` (`src/computer_control_tests.blood`) |

## Model checking

TLC2 (revision `52a6ba2`) found no invariant or property violations with the included
configurations. It explored 5,583 distinct states in total.

| Module | Distinct states | Search depth |
|---|---:|---:|
| RoutineTick | 314 | 17 |
| RunLease | 148 | 8 |
| RunLifecycle | 4,842 | 14 |
| ScreenLease | 279 | 9 |

The build runs the Blood tests. To check the bounded models independently,
install a JVM and the TLA+ tools, set `TLA_JAR` to the absolute path of
`tla2tools.jar`, and run this from `docs/formal-models/`.
The temporary directory lets each file use its TLA+ module name.
The models have terminal states, so the configurations disable deadlock
checking and keep the safety checks enabled.

```sh
set -eu
work=$(mktemp -d)
for source in *.tla; do
  module=$(awk '/^--+ MODULE / {print $3; exit}' "$source")
  cp "$source" "$work/$module.tla"
  cp "${source%.tla}.cfg" "$work/$module.cfg"
  (cd "$work" && java -cp "$TLA_JAR" tlc2.TLC -config "$module.cfg" "$module.tla")
done
```

The example bounds use two workers or two runs and short logical time
intervals. They do not measure real-world deadlines or prove correctness for
unbounded inputs. See [runtime controls](../runtime-controls.md) for the
actual deadlines and integration points.
