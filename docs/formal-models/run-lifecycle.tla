---------------------------- MODULE RunLifecycle ----------------------------
(* Run status under graceful drain (update/restart).                          *)
(* Mirrors start_async_run (src/worker.blood), begin_graceful_drain,          *)
(* clear_graceful_drain, wrk_rel_step, handoff_run_on_drain, claim_queued_run *)
(* and resume_queued_runs (src/run_reliability.blood).                        *)
(* Blood mirror tests: "run-lifecycle mirror" and "worker step boundary" in   *)
(* src/run_reliability_tests.blood.                                           *)
EXTENDS Naturals

CONSTANTS Runs, MaxTime, DrainMs

VARIABLES status, draining, deadline, now, pending
vars == <<status, draining, deadline, now, pending>>
\* status[r] \in {"none","running","queued","completed","failed","cancelled"}
\* pending[r] = there is queued steer work after the current step

Terminal == {"completed", "failed", "cancelled"}
Draining == draining /\ now < deadline

Init == status = [r \in Runs |-> "none"] /\ draining = FALSE /\ deadline = 0
        /\ now = 0 /\ pending = [r \in Runs |-> FALSE]

Tick == now < MaxTime /\ now' = now + 1 /\ UNCHANGED <<status, draining, deadline, pending>>

BeginDrain == ~Draining /\ now + DrainMs <= MaxTime
              /\ draining' = TRUE /\ deadline' = now + DrainMs
              /\ UNCHANGED <<status, now, pending>>

ClearDrain == draining /\ draining' = FALSE /\ UNCHANGED <<status, deadline, now, pending>>

\* Direct start: spawn now, or stage as queued (no worker) while draining.
Start(r) == status[r] = "none"
            /\ status' = [status EXCEPT ![r] = IF Draining THEN "queued" ELSE "running"]
            /\ UNCHANGED <<draining, deadline, now, pending>>

Steer(r) == status[r] \in {"running", "queued"} /\ pending' = [pending EXCEPT ![r] = TRUE]
            /\ UNCHANGED <<status, draining, deadline, now>>

\* Step boundary: with pending work during a drain the worker saves and hands off.
Handoff(r) == status[r] = "running" /\ Draining /\ pending[r]
              /\ status' = [status EXCEPT ![r] = "queued"]
              /\ UNCHANGED <<draining, deadline, now, pending>>

\* Claim is an atomic queued -> running update, refused while draining.
Resume(r) == status[r] = "queued" /\ ~Draining
             /\ status' = [status EXCEPT ![r] = "running"]
             /\ pending' = [pending EXCEPT ![r] = FALSE]
             /\ UNCHANGED <<draining, deadline, now>>

Finish(r, t) == status[r] = "running" /\ t \in Terminal
                /\ status' = [status EXCEPT ![r] = t]
                /\ UNCHANGED <<draining, deadline, now, pending>>

Cancel(r) == status[r] = "queued" /\ status' = [status EXCEPT ![r] = "cancelled"]
             /\ UNCHANGED <<draining, deadline, now, pending>>

Next == \/ Tick \/ BeginDrain \/ ClearDrain
        \/ \E r \in Runs : Start(r) \/ Steer(r) \/ Handoff(r) \/ Resume(r) \/ Cancel(r)
        \/ \E r \in Runs, t \in Terminal : Finish(r, t)

Spec == Init /\ [][Next]_vars

\* Invariants
DrainEndsAtDeadline == draining => deadline <= now + DrainMs   \* a drain never outlives its window

\* Action properties
NoStartWhileDraining ==
    [][\A r \in Runs : (status[r] = "none" /\ status'[r] = "running") => ~Draining]_vars
ResumeOnlyAfterDrain ==
    [][\A r \in Runs : (status[r] = "queued" /\ status'[r] = "running") => ~Draining]_vars
HandoffOnlyAtBoundary ==
    [][\A r \in Runs : (status[r] = "running" /\ status'[r] = "queued") => Draining /\ pending[r]]_vars
TerminalAbsorbing ==
    [][\A r \in Runs : status[r] \in Terminal => status'[r] = status[r]]_vars
=============================================================================
