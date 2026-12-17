# Tech-Debt Night Crew

An autonomous night-shift crew that pays down technical debt while you sleep —
and **refuses to merge anything the SonarQube quality gate has not explicitly
passed**. Built for the Night Shift hackathon with **Tirion** (every code
change) + **Omega** agents (the crew roles), gated by **SonarQube Cloud**.

> The rule that never bends: no explicit gate **OK**, no merge. Gate errors,
> timeouts and missing tokens refuse too — the crew fails closed, never open.

## Proof receipts (check them, don't trust us)

| Claim | Receipt |
|---|---|
| SonarQube quality gate on `main` | **PASS** — [SonarCloud project](https://sonarcloud.io/project/overview?id=kabla1696-ctrl_tech-debt-night-crew) (security / reliability / maintainability rating A) |
| Real fix merged through a PR after gate pass | [PR #1](https://github.com/kabla1696-ctrl/tech-debt-night-crew/pull/1) — Tirion fix (session `sess_7b7aa5c4526d257d`), SonarCloud Code Analysis **pass**, merged `c15a0cc` |
| Gate refusal is real, not theatre | `npm run demo` → Fixed 2, **Refused 1**; refused list in [`runs/morning-report.md`](runs/morning-report.md) |
| Every decision auditable | [`runs/proof-ledger.jsonl`](runs/proof-ledger.jsonl) — append-only, run id + mode + branch + gate status per line |
| Pull-the-plug resume, zero redone work | `npm run pull-the-plug` → SIGKILL mid-run, restart, ledger assertions PASS; log in [`runs/pull-the-plug-proof.log`](runs/pull-the-plug-proof.log) |
| Tests | `npm test` — 9/9, incl. fail-closed gate and no-redo resume |
| 6h+ unattended run | Scheduled night of 20→21 Dec (`npm run loop`, heartbeat log); log lands in `runs/` — status is stated honestly until it exists |

## How the crew works

```
SonarQube Cloud issues
        │
   [ Scout ]      ranks severity ÷ effort, security hotspots excluded
        │
   [ Fixer ]      branch fix/<key>, hands the fix to Tirion headless
                  (bounded: --max-model-requests 12, no subagents)
        │
 [ Gatekeeper ]   polls the SonarQube quality gate
                  OK  → merge to main
                  anything else → REFUSED, branch kept for a human,
                                  main untouched, reason in the report
        │
  [ Reporter ]    morning report + proof ledger + timestamped run log
        ▲
 [ State ]        atomic state.json checkpoint after every issue;
                  killed runs resume, finished work is never redone
```

Omega agent specs for the four roles live in [`omega/`](omega/)
(`scout`, `fixer`, `gatekeeper`, `reporter`, `crew-orchestrator`).
Tirion makes every code change; Omega agents coordinate the crew;
SonarQube decides what is allowed to land. One tool alone cannot do this —
that is the point.

Safety details judges can verify in code:

- **Fail-closed gate** (`src/sonar.js`): any API error/timeout/missing token
  returns gate `ERROR`, never `OK`.
- **No shell, anywhere** (`src/fixer.js`, `src/gatekeeper.js`): `execFile`
  argument arrays only, sanitized branch names, fixed `PATH` — issue text
  cannot inject commands.
- **Dirty-tree refusal**: the Fixer will not sweep unrelated work into a fix
  commit, and never commits `state.json` / `runs/`.
- **Demo touches no git and no real state**: isolated demo checkpoint,
  simulated gate, clearly tagged `simulated-demo` in the ledger.

## Run it

```bash
git clone https://github.com/kabla1696-ctrl/tech-debt-night-crew.git
cd tech-debt-night-crew
npm install
npm test            # 9/9
npm run demo        # offline: Fixed 2 / Refused 1 + morning report
npm run pull-the-plug   # SIGKILL mid-run, resume, assertions
```

Live mode (needs a SonarQube Cloud token + Tirion on PATH):

```bash
cp .env.example .env   # set SONAR_TOKEN; never commit .env
npm start              # one live cycle
npm run loop           # unattended: cycle + heartbeat every POLL_MINUTES,
                       # up to MAX_RUNTIME_MINUTES (default 360 = 6h)
npm run report         # rebuild morning report from the proof ledger
```

An empty queue costs no model quota: Tirion is only invoked when the Scout
finds a fresh issue, and each fix is capped at 12 model requests.

## Morning report

[`runs/morning-report.md`](runs/morning-report.md) is written for the human
with coffee: what merged (with branch + gate verdict), **what the gate
refused and why**, what needs a human, and where the proof lives. The refused
list is a feature — a crew that only reports successes is hiding something.

## Demo

3-minute script: [`DEMO.md`](DEMO.md) — gate refusal moment, pull-the-plug
kill/resume, morning report, proof ledger, SonarCloud gate.

## Honest limitations

- Live issue fetching needs `SONAR_TOKEN`; without it the crew refuses to
  merge anything (by design) and says so in the report.
- The 6h unattended log is scheduled for 20→21 Dec and does not exist yet;
  the loop, heartbeat and checkpointing it relies on are tested today.
- Complex multi-file refactors that keep failing the gate are handed to a
  human with the branch kept — the crew would rather refuse than guess.
