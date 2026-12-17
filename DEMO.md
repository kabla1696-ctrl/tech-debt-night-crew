# Demo script (<= 3 minutes)

Goal: show all four qualify gates fast — Tirion-built, Sonar gate PASS,
unattended crew with log, pull-the-plug resume — plus the refusal moment
nobody else demos.

| Time | Show | Say |
|---|---|---|
| 0:00–0:20 | README proof table + SonarCloud project | "Tech-Debt Night Crew. Omega agents run the crew, Tirion makes every code change, SonarQube decides what may merge. Gate on main: PASS." |
| 0:20–0:50 | `npm run demo` live | "Scout ranks three issues. Fixer branches and hands each to Tirion. Watch the third one — the gate says no…" |
| 0:50–1:10 | Demo output: Fixed 2 / Refused 1 + Gauntlet refusal | "Refused. Nothing merged, branch kept, reason logged. Adversarial gauntlet blocks 6/6 injection/bypass attempts. We fail closed, never open." |
| 1:10–1:40 | `runs/morning-report.md` + Judge Replay (`npm run judge-replay`) | "Morning report and judge replay verdict: 7/7 PASS in one command. A crew that only reports success is hiding something." |
| 1:40–2:15 | `npm run pull-the-plug` | "Kill it mid-run — SIGKILL, power loss. Restart: checkpoint resume, finished work not redone. Assertions read the proof ledger, not console claims." |
| 2:15–2:40 | Merged PR #6 + hash-linked receipts | "Real fix, real PR #6, merged only after the Sonar gate passed. Hash-linked receipts ensure tamper-evident auditability." |
| 2:40–3:00 | `omega/` specs + loop command | "Real Omega runtime: specs become agents, each cycle is an Omega workflow with checkpoints and traces, Tirion runs as an Omega subagent. `npm run loop` runs unattended 6h+ with heartbeat logs; empty queue costs no model quota. It works nights. You read one report." |

Prep checklist: terminal font large (no secrets on screen), `npm test` green beforehand, SonarCloud tab open, PR #6 tab open, show Sonar gate + PR #6, demo + pull-the-plug rehearsed once (both < 10s). Note: Demo video is not done yet.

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
