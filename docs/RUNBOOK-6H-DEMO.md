# Runbook: 6-Hour Unattended Demo Run (Dec 20–21)

This runbook defines the exact procedure for executing the 6-hour unattended tech-debt night crew demo run.

## 1. Preflight Gate Check
Before starting the 6-hour unattended run, verify the following preflight conditions:
1. **Clean Worktree:** Ensure `git status` reports a clean working tree on `main` (or the target run branch).
2. **Environment Variables:** Verify required environment tokens/configuration are present (e.g., SonarQube token, LLM credentials).
3. **Preflight Gate Command:**
   ```bash
   npm test
   npm run gauntlet
   npm run judge-replay
   node src/cli.js run --dry-run
   ```
   Must pass successfully (exit code 0) verifying clean tree, gauntlet refusal, judge replay verdict, and dry-run single-cycle execution (simulated, touches no git/real state). Note: unknown flags and combining `--loop` with `--dry-run` are rejected.

---

## 2. Execution Procedure

### Token & Work-Queue Blocker Notice
**DO NOT start the 6-hour unattended run with an empty queue or without a verified token.**
- The live loop requires a valid `SONAR_TOKEN` (SonarQube Cloud token for project `kabla1696-ctrl_tech-debt-night-crew`) or `SONAR_PUBLIC_READ=true`, plus a real open-issue work queue.
- Without a token or public read enabled, the gate fails closed (`ERROR`) and an empty 6-hour run proves nothing.
- Verify your open-issue work queue beforehand via the SonarCloud project issues page or the Scout module.

### Step 1: Verification & Tests
Run the test suite and dry-run checks:
```bash
npm test
node scripts/dry-run-readiness.mjs
```

### Step 2: Dry-Run Verification
Perform a dry-run check to ensure all components and mock/live integrations respond correctly:
```bash
node src/cli.js run --dry-run
```
Unknown flags and combining --loop with --dry-run are rejected with an error.

### Step 3: Start the Unattended 6-Hour Loop
Launch the unattended loop with `MAX_RUNTIME_MINUTES=420` (420 minutes ensures a true 6h+ window after startup/poll boundaries; setting it to exactly 360 can land under 6h):
```bash
MAX_RUNTIME_MINUTES=420 npm run loop
```
*(Alternative: `MAX_RUNTIME_MINUTES=420 node src/cli.js run --loop`)*
- **Heartbeat Log Location:** Check console output or log files written under `runs/` for periodic heartbeats.
- **Do-Not-Touch Rule:** Monitor heartbeats and logs periodically without interacting with or interrupting the running process (`node src/cli.js report`).

---

## 3. Checkpoint & Pull-the-Plug Recovery
In the event of a simulated or actual power loss, host interruption, or crash:
1. **Pull the Plug (Simulation):** If testing resilience:
   ```bash
   npm run pull-the-plug
   ```
2. **Recovery:** The state manager automatically detects checkpoints upon restart. Resume the run cleanly by relaunching:
   ```bash
   npm run loop
   ```
   *Note: Corrupt checkpoints restart clean without crashing.*

---

## 4. Morning Report & Verification
After the 6-hour run completes or terminates:
1. Generate and view the final summary report:
   ```bash
   npm run report
   ```
2. Inspect `state.json` and proofs ledger under `runs/` to confirm:
   - Completed fixes vs. refused work.
   - Run ID and operating mode.
   - Zero unhandled crashes.

---

## 5. What Counts as Failure
An unattended run attempt is classified as a **failure** if:
- An unhandled exception or crash terminates the loop process prematurely without checkpoint persistence.
- The gatekeeper incorrectly passes on an invalid/failing Sonar status (fail-closed violation).
- Duplicate fixes or redundant work are re-executed after a checkpoint resume.
- Heartbeats freeze or halt for longer than the configured dead-man timeout without logging.
