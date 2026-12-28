------------------------------ MODULE RunLease ------------------------------
(* One run's lease, owned by at most one worker at a time.                    *)
(* Mirrors rel_next_lease / acquire_run_lease / checkpoint_run_step /         *)
(* handoff_run_on_drain / complete_run_lease in src/run_reliability.blood.    *)
(* Blood mirror test: "run-lease mirror" in src/run_reliability_tests.blood.  *)
EXTENDS Naturals

CONSTANTS Workers, MaxFence, MaxStep
NoOwner == "none"

VARIABLES owner, fence, state, step, live, wrote
vars == <<owner, fence, state, step, live, wrote>>
\* state \in {"none","active","resumable","completed"}
\* live  = the lease has not expired (abstracts expires_ms > now)
\* wrote = fence token of the last accepted checkpoint (0 = none)

Init == owner = NoOwner /\ fence = 0 /\ state = "none" /\ step = 0
        /\ live = FALSE /\ wrote = 0

\* Fresh lease, or takeover of an expired/handed-off lease: fence + 1,
\* step and checkpoint are kept. A live lease held by another worker is refused.
Acquire(w) ==
    /\ state /= "completed"
    /\ fence < MaxFence
    /\ ~(state = "active" /\ live /\ owner /= w)
    /\ IF state = "active" /\ live /\ owner = w
         THEN UNCHANGED fence
         ELSE fence' = fence + 1
    /\ owner' = w /\ state' = "active" /\ live' = TRUE
    /\ UNCHANGED <<step, wrote>>

\* Step-boundary checkpoint: only the current fence, only forward.
Checkpoint(w, f, s) ==
    /\ state = "active" /\ owner = w /\ f = fence
    /\ s > step /\ s <= MaxStep
    /\ step' = s /\ wrote' = f /\ live' = TRUE
    /\ UNCHANGED <<owner, fence, state>>

Expire == live /\ live' = FALSE /\ UNCHANGED <<owner, fence, state, step, wrote>>

\* Graceful drain: the owner hands the lease back at a step boundary.
Handoff(w) ==
    /\ state = "active" /\ owner = w
    /\ state' = "resumable" /\ live' = FALSE /\ owner' = NoOwner
    /\ UNCHANGED <<fence, step, wrote>>

Complete(w) ==
    /\ state = "active" /\ owner = w
    /\ state' = "completed" /\ live' = FALSE
    /\ UNCHANGED <<owner, fence, step, wrote>>

Next == \/ \E w \in Workers : Acquire(w) \/ Handoff(w) \/ Complete(w)
        \/ \E w \in Workers, f \in 1..MaxFence, s \in 1..MaxStep : Checkpoint(w, f, s)
        \/ Expire

Spec == Init /\ [][Next]_vars

TypeOK == owner \in Workers \cup {NoOwner} /\ fence \in 0..MaxFence
          /\ state \in {"none", "active", "resumable", "completed"}
          /\ step \in 0..MaxStep /\ wrote \in 0..MaxFence

\* Invariants (state predicates)
SingleActiveOwner == state = "active" => owner \in Workers

\* Action properties (checked as temporal properties)
StaleFenceRejected == [][step' > step => state = "active" /\ wrote' = fence]_vars
FenceMonotonic == [][fence' >= fence]_vars
CheckpointMonotonic == [][step' >= step]_vars
CompletedIsFinal == [][state = "completed" => state' = "completed"]_vars
=============================================================================
