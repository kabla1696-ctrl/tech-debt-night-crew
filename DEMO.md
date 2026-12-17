# Demo script (<= 3 minutes)

Goal: show all four qualify gates fast — Tirion-built, Sonar gate PASS,
unattended crew with log, pull-the-plug resume — plus the refusal moment
nobody else demos.

| Time | Show | Say |
|---|---|---|
| 0:00–0:20 | README proof table + SonarCloud project | "Tech-Debt Night Crew. Omega agents run the crew, Tirion makes every code change, SonarQube decides what may merge. Gate on main: PASS." |
| 0:20–0:50 | `npm run demo` live | "Scout ranks three issues. Fixer branches and hands each to Tirion. Watch the third one — the gate says no…" |
| 0:50–1:10 | Demo output: Fixed 2 / Refused 1 | "Refused. Nothing merged, branch kept, reason logged. Errors and timeouts refuse too — we fail closed, never open." |
| 1:10–1:40 | `runs/morning-report.md` | "Morning report: merged table with gate verdicts, the refused list with reasons, needs-human, proof links. A crew that only reports success is hiding something." |
| 1:40–2:15 | `npm run pull-the-plug` | "Kill it mid-run — SIGKILL, power loss. Restart: checkpoint resume, finished work not redone. Assertions read the proof ledger, not console claims." |
| 2:15–2:40 | Merged PR + proof ledger lines | "Real fix, real PR, merged only after the Sonar gate passed. Every decision is one append-only ledger line: run, branch, gate, timestamp." |
| 2:40–3:00 | `omega/` specs + loop command | "Real Omega runtime: specs become agents, each cycle is an Omega workflow with checkpoints and traces, Tirion runs as an Omega subagent. `npm run loop` runs unattended 6h+ with heartbeat logs; empty queue costs no model quota. It works nights. You read one report." |

Prep checklist: terminal font large, `npm test` green beforehand, SonarCloud
tab open, PR tab open, demo + pull-the-plug rehearsed once (both < 10s).

## Timing verified (17 Dec 2026, build machine)

Every command in the script was measured, not estimated:

| Command | Measured | Script slot |
|---|---|---|
| `npm run demo` | ~1.7s (incl. Omega workflow startup) | 0:20–1:10 (narration-bound) |
| `npm run pull-the-plug` | ~5s | 1:40–2:15 (narration-bound) |
| `npm test` | ~4s (25/25) | prep checklist, before recording |
| `npm run dry-run` | ~9s (5 cycles) | optional cutaway: heartbeat + checkpoint proof, honestly labelled not-the-6h-run |

Total command time is under 15 seconds; the 3 minutes are spent talking,
which is the point — there is slack to let the refusal moment land.
If a live command ever misbehaves on recording day, fall back to the
captured assets: `runs/demo-transcript.md` and `docs/demo-terminal.svg`
(regenerate fresh ones any time with `npm run demo-assets`).
