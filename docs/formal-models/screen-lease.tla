---------------------------- MODULE ScreenLease ----------------------------
(* One screen (browser profile) shared by bots and a human.                  *)
(* Mirrors request_human_takeover, acquire_human_screen_lease,               *)
(* heartbeat/release_human_screen_lease, acquire_bot_screen_lease and        *)
(* assert_bot_screen_allowed in src/computer_control.blood.                  *)
(* Blood mirror test: "screen-lease mirror" in src/computer_control_tests.blood. *)
EXTENDS Naturals

CONSTANTS Bots, MaxTime, AwakeHold, LeaseMs

VARIABLES now, state, holder, expires, awakeUntil, botActed
vars == <<now, state, holder, expires, awakeUntil, botActed>>
\* state \in {"idle","bot_active","waiting_takeover","human_held"}
\* botActed = the last step was a bot screen action

HumanBlocks == \/ state = "human_held" /\ expires > now
               \/ state = "waiting_takeover" /\ awakeUntil > now
BotMayAct == ~HumanBlocks

Init == now = 0 /\ state = "idle" /\ holder = "none" /\ expires = 0
        /\ awakeUntil = 0 /\ botActed = FALSE

Tick == now < MaxTime /\ now' = now + 1 /\ botActed' = FALSE
        /\ UNCHANGED <<state, holder, expires, awakeUntil>>

BotAcquire(b) == BotMayAct
    /\ ~(state = "bot_active" /\ expires > now /\ holder /= b)
    /\ state' = "bot_active" /\ holder' = b /\ expires' = now + LeaseMs
    /\ botActed' = FALSE /\ UNCHANGED <<now, awakeUntil>>

\* Every guarded browser call re-checks the lease (cc_guarded_browser_exec).
BotAct(b) == BotMayAct /\ botActed' = TRUE
    /\ UNCHANGED <<now, state, holder, expires, awakeUntil>>

RequestTakeover == state' = "waiting_takeover" /\ holder' = "human"
    /\ awakeUntil' = now + AwakeHold /\ expires' = now + AwakeHold
    /\ botActed' = FALSE /\ UNCHANGED now

HumanAcquire == state' = "human_held" /\ holder' = "human"
    /\ expires' = now + LeaseMs /\ awakeUntil' = now + AwakeHold
    /\ botActed' = FALSE /\ UNCHANGED now

HumanHeartbeat == state = "human_held" /\ expires' = now + LeaseMs
    /\ botActed' = FALSE /\ UNCHANGED <<now, state, holder, awakeUntil>>

HumanRelease == state \in {"human_held", "waiting_takeover"}
    /\ state' = "idle" /\ holder' = "none" /\ expires' = 0 /\ awakeUntil' = 0
    /\ botActed' = FALSE /\ UNCHANGED now

Next == \/ Tick \/ RequestTakeover \/ HumanAcquire \/ HumanHeartbeat \/ HumanRelease
        \/ \E b \in Bots : BotAcquire(b) \/ BotAct(b)
Spec == Init /\ [][Next]_vars

\* Invariants
HumanExclusive == botActed => ~(state = "human_held" /\ expires > now)
WaitingBlocksBots == botActed => ~(state = "waiting_takeover" /\ awakeUntil > now)
AwakeHoldBounded == state = "waiting_takeover" => awakeUntil <= now + AwakeHold
BotActiveHasOwner == state = "bot_active" => holder \in Bots
=============================================================================
