---------------------------- MODULE RoutineTick ----------------------------
(* One routine's timer: missed ticks coalesce into one pending slot, a run   *)
(* that starts >= LateMs after its due time is flagged late, and nothing     *)
(* fires after the end date.                                                 *)
(* Mirrors coalesce_routine_tick, clear_pending_routine_tick,                *)
(* evaluate_late_run and evaluate_end_date in src/routine_filters.blood.     *)
(* Blood mirror test: "routine-tick mirror" in src/run_reliability_tests.blood. *)
EXTENDS Naturals

CONSTANTS MaxTime, LateMs, EndsAt   \* EndsAt = 0 means no end date

VARIABLES now, pendingDue, fired, lastLate, lastDue, lastStart
vars == <<now, pendingDue, fired, lastLate, lastDue, lastStart>>

Expired == EndsAt > 0 /\ now > EndsAt
Max(a, b) == IF a > b THEN a ELSE b

Init == now = 0 /\ pendingDue = 0 /\ fired = 0
        /\ lastLate = FALSE /\ lastDue = 0 /\ lastStart = 0

Tick == now < MaxTime /\ now' = now + 1
        /\ UNCHANGED <<pendingDue, fired, lastLate, lastDue, lastStart>>

\* A due slot arrives; it merges into the single pending slot (latest due wins).
Due(d) == d <= now /\ d > lastDue /\ ~Expired
          /\ pendingDue' = Max(pendingDue, d)
          /\ UNCHANGED <<now, fired, lastLate, lastDue, lastStart>>

\* The pending slot fires; the late flag is computed from due vs start.
Fire == pendingDue > 0 /\ ~Expired
        /\ fired' = fired + 1 /\ pendingDue' = 0
        /\ lastDue' = pendingDue /\ lastStart' = now
        /\ lastLate' = (now - pendingDue >= LateMs)
        /\ UNCHANGED now

Next == Tick \/ Fire \/ \E d \in 1..MaxTime : Due(d)
Spec == Init /\ [][Next]_vars

\* Invariants (one pending slot is structural: pendingDue is a single value)
CoalesceBounded == pendingDue <= now
LateRunSoundness == fired > 0 => (lastLate <=> lastStart - lastDue >= LateMs)
RetiredNeverFires == fired > lastDue /\ EndsAt > 0 => lastStart <= EndsAt
=============================================================================
