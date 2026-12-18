# Tech-Debt Night Crew — Morning Report (overnight run, 17–18 Dec 2026)

Clean night: everything the crew touched passed the gate.

| Fixed & merged | Refused by gate | Needs human | Cycles | Mode |
|---|---|---|---|---|
| 3 | 0 | 0 | 17 | live |

Unattended window: started 2026-12-17 22:53 Dhaka (16:53Z), finished
2026-12-18 05:53 Dhaka (23:53Z) — 420 minutes, poll every 30 minutes,
17 cycles, nobody touched it. Full heartbeat log:
`runs/night-crew-loop.log`; per-cycle logs:
`runs/night-crew-loop-cycle-1.log` … `runs/night-crew-loop-cycle-17.log`.

## Fixed and merged (3, all in cycle 1)

| Issue | What | Branch | Sonar gate |
|---|---|---|---|
| AaKDA5fldvC7M8G3D1wy | Use `[[` instead of `[` in scripts/pull-the-plug.sh | fix/AaKDA5fldvC7M8G3D1wy | OK |
| AaKC25OEOV2USCWVXpgp | Use `[[` instead of `[` in scripts/pull-the-plug.sh | fix/AaKC25OEOV2USCWVXpgp | OK |
| AaKC25MoOV2USCWVXpgo | Simplify a super-linear regex | fix/AaKC25MoOV2USCWVXpgo | OK |

## Refused — gate said no, nothing merged (0)

_Nothing refused. The gate said yes to everything it was shown._

## Needs a human (0)

_None. No human needed._

## Honest note on cycles 2–17

The queue was empty after cycle 1: the Scout kept ranking the same 3
issues, and every later cycle skipped them as already processed
(state resume check, no-redo) and finished 0/0/0. So the crew proved it
can stay up all night, checkpoint, and never redo finished work — but
it did not find new work to do after the first cycle. A bigger issue
queue is the next improvement; we are not dressing that up.

## Proof

- Every decision above is one append-only, hash-chained line in
  `runs/proof-ledger.jsonl` (run id, mode, branch, gate status, timestamp).
- SonarQube Cloud: [kabla1696-ctrl_tech-debt-night-crew](https://sonarcloud.io/project/overview?id=kabla1696-ctrl_tech-debt-night-crew)
- Rule that never bends: no explicit gate **OK**, no merge. Errors,
  timeouts and missing tokens refuse too.

## What happens next

Refused branches are kept for inspection, not deleted. Needs-human items
stay in the queue for the next night unless a human closes them.
