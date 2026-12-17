# Demo transcript (captured, not staged)

Captured 2026-12-17T07:42:30.535Z by `npm run demo-assets` on the build machine.
Simulated gate, temp sandbox: no git touched, no network, no model calls.
Timings are measured wall-clock for the command itself; the 3-minute demo
in [DEMO.md](../DEMO.md) is narration-bound, not command-bound.

## `$ npm run demo` (0.04s)

```text
Running Tech-Debt Night Crew in OFFLINE DEMO mode (simulated gate, no git touched)...

DEMO COMPLETE!
- Fixed: 2
- Refused (gate said no, nothing merged): 1
- Needs Human: 0
Morning report: <sandbox>/runs/morning-report.md
Proof ledger: <sandbox>/runs/proof-ledger.jsonl
```

## Morning report it wrote (`runs/morning-report.md`)

```markdown
# Tech-Debt Night Crew — Morning Report (2026-12-17)

Honest night: the gate refused some work and it was NOT merged. Details below.

| Fixed & merged | Refused by gate | Needs human | Mode |
|---|---|---|---|
| 2 | 1 | 0 | simulated-demo |

Run: `demo-run` · started 2026-12-17T07:42:30.529Z · finished 2026-12-17T07:42:30.532Z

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
```

## Proof ledger it appended (`runs/proof-ledger.jsonl`)

```jsonl
{"timestamp":"2026-12-17T07:42:30.530Z","runId":"demo-run","mode":"simulated-demo","issueKey":"ISSUE-001","branch":"fix/ISSUE-001","gateStatus":"OK","action":"merged","message":"Gate PASSED for ISSUE-001. Simulated merge of fix/ISSUE-001 to main."}
{"timestamp":"2026-12-17T07:42:30.531Z","runId":"demo-run","mode":"simulated-demo","issueKey":"ISSUE-002","branch":"fix/ISSUE-002","gateStatus":"OK","action":"merged","message":"Gate PASSED for ISSUE-002. Simulated merge of fix/ISSUE-002 to main."}
{"timestamp":"2026-12-17T07:42:30.532Z","runId":"demo-run","mode":"simulated-demo","issueKey":"ISSUE-003","branch":"fix/ISSUE-003","gateStatus":"ERROR","action":"refused","message":"Gate FAILED (ERROR) for ISSUE-003. Merge REFUSED; fix/ISSUE-003 kept for human review, main untouched."}
```

## Other demo commands (measured 17 Dec 2026 on the build machine; re-run to re-measure)

| Command | Measured | What it proves |
|---|---|---|
| `npm test` | ~1.4s | fail-closed gate, refusal, no-redo resume, loop heartbeat |
| `npm run pull-the-plug` | ~1.2s | SIGKILL mid-run, restart, ledger assertions PASS |
| `npm run dry-run` | ~9s | short loop: heartbeats + checkpoint + no redo (NOT the 6h run) |
| `npm run demo` | 0.04s | Fixed 2 / Refused 1, morning report, proof ledger |

Reproduce everything: `npm install && npm test && npm run demo && npm run pull-the-plug && npm run dry-run`
