# Tech-Debt Night Crew — Morning Report (2026-12-17)

Honest night: the gate refused some work and it was NOT merged. Details below.

| Fixed & merged | Refused by gate | Needs human | Mode |
|---|---|---|---|
| 2 | 1 | 0 | simulated-demo |

Run: `demo-run` · started 2026-12-17T07:11:14.777Z · finished 2026-12-17T07:11:14.780Z

## Fixed and merged (2)

| Issue | What | Branch | Sonar gate |
|---|---|---|---|
| ISSUE-001 | Unused variable unusedConfig in legacy.js | `fix/ISSUE-001` | **OK** |
| ISSUE-002 | Use === instead of == in legacy.js | `fix/ISSUE-002` | **OK** |

## Refused — gate said no, nothing merged (1)

- **ISSUE-003** — Gate FAILED (ERROR) for ISSUE-003. Merge REFUSED; fix/ISSUE-003 kept for human review, main untouched.

## Needs a human (0)

_None. No human needed._

## Proof

- Every decision above is one append-only line in `runs/proof-ledger.jsonl` (run id, mode, branch, gate status, timestamp).
- SonarQube Cloud: [kabla1696-ctrl_tech-debt-night-crew](https://sonarcloud.io/project/overview?id=kabla1696-ctrl_tech-debt-night-crew)
- Rule that never bends: no explicit gate **OK**, no merge. Errors, timeouts and missing tokens refuse too.

## What happens next

Refused branches are kept for inspection, not deleted. Needs-human items stay
in the queue for the next night unless a human closes them.
