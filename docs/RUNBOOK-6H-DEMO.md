# Runbook: 6-Hour Unattended Demo Run (Dec 20–21)

This runbook defines the exact procedure for executing the 6-hour unattended tech-debt night crew demo run.

## 1. Preflight Gate Check
Before starting the 6-hour unattended run, verify the following preflight conditions:
1. **Clean Worktree:** Ensure `git status` reports a clean working tree on `main` (or the target run branch).
2. **Environment Variables:** Verify required environment tokens/configuration are present (e.g., SonarQube token, LLM credentials).
3. **Preflight Gate Command:**
   ```bash
   node src/cli.js run
   ```
   Must pass successfully (exit code 0) verifying gatekeeper connectivity and dry-run execution.

---

## 2. Execution Procedure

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

### Step 3: Start the Unattended Loop
Start the unattended loop for the 6-hour session:
```bash
npm run loop
```
*(Alternative: `node src/cli.js run --loop`)*

### Step 4: Heartbeat & Log Monitoring
- Monitor heartbeats and logs periodically without interacting with or interrupting the running process:
  ```bash
  node src/cli.js report
  ```
- Check output files under `runs/` or console logs for periodic heartbeats.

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
