# Tech-Debt Night Crew — Morning Report (2026-12-18)

TL;DR: 3 fixed, 0 refused, 0 need you. Coffee first, details below.

Clean night: everything the crew touched passed the gate.

| Fixed & merged | Refused by gate | Needs human | Cycles | Duration | Mode |
|---|---|---|---|---|---|
| 3 | 0 | 0 | 17 | 420 min | live |

Run: `night-crew-loop` · started 2026-12-17 16:53Z · finished 2026-12-17 23:53Z

## What went wrong (honest first)

- **Gate / Queue honesty:** queue was empty for 16 cycle(s) and already-processed issues were skipped (no-redo).

## Fixed and merged (3)

| Issue | What | Link | Sonar gate |
|---|---|---|---|
| AaKDA5fldvC7M8G3D1wy | Use `[[` instead of `[` in scripts/pull-the-plug.sh | [branch](https://github.com/kabla1696-ctrl/tech-debt-night-crew/tree/fix/AaKDA5fldvC7M8G3D1wy) | `OK` |
| AaKC25OEOV2USCWVXpgp | Use `[[` instead of `[` in scripts/pull-the-plug.sh | [branch](https://github.com/kabla1696-ctrl/tech-debt-night-crew/tree/fix/AaKC25OEOV2USCWVXpgp) | `OK` |
| AaKC25MoOV2USCWVXpgo | Simplify a super-linear regex | [PR](https://github.com/kabla1696-ctrl/tech-debt-night-crew/pull/12) | `OK` |

## Refused — gate said no, nothing merged (0)

_Nothing refused. The gate said yes to everything, or the queue was empty._

## Needs a human (0)

_None. No human needed._

## How to read this in 30 seconds

1. **TL;DR**: 3 fixed, 0 refused, 0 need your input.
2. **What went wrong**: After cycle 1, the queue was empty (honest weakness). The crew stayed up 7 hours (420 minutes, 17 cycles), checkpointing cleanly and skipping already-processed issues with zero redone work.
3. **Receipts**: Verified against `runs/proof-ledger.jsonl`, heartbeat log `runs/night-crew-loop.log`, and PR #12.

## Night 2 happened (20 Dec) — honest update

Cycle 1 merged an external fix, [qs PR #2](https://github.com/kabla1696-ctrl/qs/pull/2)
(tape tests 1516/1516), joining [qs PR #1](https://github.com/kabla1696-ctrl/qs/pull/1)
from 18 Dec. Then the run ended early after that single cycle. We are not
calling it a second 6-hour run — Night 1 above (420 min, 17 cycles,
untouched) is the unattended proof. A crew that reports its own short
night is a crew you can leave running.

## Proof

- Every decision above is one append-only line in `runs/proof-ledger.jsonl` (run id, mode, branch, gate status, timestamp).
- Heartbeat log: `runs/night-crew-loop.log`
- SonarQube Cloud: [kabla1696-ctrl_tech-debt-night-crew](https://sonarcloud.io/project/overview?id=kabla1696-ctrl_tech-debt-night-crew)
- Repository: [tech-debt-night-crew](https://github.com/kabla1696-ctrl/tech-debt-night-crew)
- Rule that never bends: no explicit gate **OK**, no merge. Errors, timeouts and missing tokens refuse too.

## What happens next

Refused branches are kept for inspection, not deleted. Needs-human items stay
in the queue for the next night unless a human closes them.
