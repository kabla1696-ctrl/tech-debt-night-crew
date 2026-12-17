# Tech-Debt Night Crew

Autonomous Night Shift hackathon agent crew powered by Tirion + Omega agents for continuous technical debt remediation with rigorous SonarQube quality gate enforcement. Nothing gets merged unless the SonarQube quality gate passes.

## What & Why
Tech-debt accumulates silently. Tech-Debt Night Crew operates autonomously overnight, discovering open SonarQube code smells and bugs, prioritizing them by severity and effort, invoking Tirion to craft fixes, and verifying through the SonarQube quality gate before safely merging to `main`.

## Architecture

```
[ SonarQube Cloud API ]
         │
         ▼
     [ Scout ]  ──(ranks by severity / effort, skips security hotspots)
         │
         ▼
     [ Fixer ]  ──(branches fix/<key>, invokes tirion --prompt headless, commits)
         │
         ▼
[ Gatekeeper ]  ──(polls quality gate; PASS -> merge to main; FAIL -> revert branch)
         │
         ▼
    [ Reporter ] ──(writes runs/<date>.log, morning-report.md, proof-ledger.jsonl)
         ▲
         │
    [ State Manager ] ──(atomic state.json checkpoint, resume, no-redo)
```

## Setup

```bash
git clone https://github.com/kabla1696-ctrl/tech-debt-night-crew.git
cd tech-debt-night-crew
npm install
```

## Environment Variables (`.env.example`)
Copy `.env.example` to `.env` and configure:
- `SONAR_TOKEN`: SonarQube Cloud API token
- `SONAR_ORG`: `kabla1696-ctrl`
- `SONAR_PROJECT`: `kabla1696-ctrl_tech-debt-night-crew`
- `TIRION_BIN`: Path to tirion binary
- `MAX_FIXES`: Max fixes per run (default: 5)
- `POLL_MINUTES`: Polling interval in minutes (default: 30)
- `DRY_RUN`: Set to `true` for dry-run simulation

## Demo Mode (Fully Offline)
Run the offline demo showcasing ranking, fix branch simulation, gate PASS, gate FAIL (automatic branch reversion and refusal tracking), proof ledger entries, and morning report generation:
```bash
npm run demo
```

## 6h Unattended Run Instructions
To run autonomously for 6 hours:
```bash
MAX_FIXES=10 npm start
```
(Operates in a recurring background loop or cron job).

## Pull-the-Plug Resume Test
To verify state persistence and idempotent resume (no-redo):
```bash
./scripts/pull-the-plug.sh
```

## SonarCloud Project Link
[SonarCloud Project Dashboard](https://sonarcloud.io/project/overview?id=kabla1696-ctrl_tech-debt-night-crew)

## Rival Differentiation Proof
While many tech-debt agents blindly apply code edits and merge broken code, Tech-Debt Night Crew differentiates through:
1. **Never Merge Without Gate Pass**: Strict Gatekeeper enforcement that immediately reverts fix branches on quality gate failure or timeout without polluting `main`.
2. **Atomic Proof Ledger (`runs/proof-ledger.jsonl`)**: Append-only immutable audit trail recording issue key, branch name, gate status, and timestamp for every decision.
3. **Robust State Resume & Pull-the-Plug Safety**: Atomic `state.json` checkpoints ensuring interrupted runs never re-attempt completed work.
4. **Omega + Tirion Synergy**: Standardized Omega agent specifications (`omega/` spec JSONs validated) paired with Tirion headless bounded prompt execution (`--max-model-requests 25 --timeout 900`).

## Honest Limitations
- Relies on SonarQube Cloud connectivity and token validity for live mode (offline demo fully operational without live token).
- Complex multi-file refactoring may require human review when gate fails repeatedly.
