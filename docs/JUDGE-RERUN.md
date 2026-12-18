# One-Page Judge Rerun Guide

Verify all core claims of the Tech-Debt Night Crew in under 5 minutes. No token or network connection is required for these local verification steps.

---

## Prerequisites
- **Node.js**: Version 20+ (matching `package.json` engines / runtime environment).
- **Shell**: Bash (on Windows, use WSL for shell script execution).

---

## Exact Commands in Order

Run the following commands sequentially from the repository root:

1. **Install Dependencies**
   - Command: `npm install` (or `npm ci`)
   - Expected Result: Dependencies installed successfully.
   - Time Estimate: ~10s

2. **Run Test Suite**
   - Command: `npm test`
   - Expected Result: `64/64` tests passing successfully.
   - Time Estimate: ~5s

3. **Run Demo**
   - Command: `npm run demo`
   - Expected Result: `Fixed 2 Refused 1`, followed by morning report output.
   - Time Estimate: ~2s

4. **Run Gate Gauntlet**
   - Command: `npm run gauntlet`
   - Expected Result: Adversarial gauntlet executes 6 tests; all `6/6 refused`.
   - Time Estimate: ~3s

5. **Verify Receipts**
   - Command: `npm run verify-receipts`
   - Expected Result: Cryptographic proof ledger chain verified (`verifyChain ok`).
   - Time Estimate: ~1s

6. **Judge Replay Pack**
   - Command: `npm run judge-replay`
   - Expected Result: `7/7` PASS verdict in `runs/judge-replay-verdict.json`.
   - Time Estimate: ~2s

7. **Dry Run (Loop Mechanics)**
   - Command: `npm run dry-run`
   - Expected Result: 5 cycles completed, heartbeat logging every cycle, checkpoint and no-redo assertions PASS. *(Honestly labelled: this is a 9s short proof, not the 6-hour run).*
   - Time Estimate: ~10s

8. **Pull-the-Plug Resume Test**
   - Command: `npm run pull-the-plug`
   - Expected Result: SIGKILL mid-run simulation, restart, ledger assertions PASS.
   - Time Estimate: ~3s

---

## Troubleshooting & Notes
- **No Token Needed**: All local commands (`npm test`, `npm run demo`, `npm run gauntlet`, `npm run verify-receipts`, `npm run judge-replay`, `npm run dry-run`, `npm run pull-the-plug`) run offline with mock or simulated gates.
- **Fail-Closed by Design**: Without a `SONAR_TOKEN`, live SonarQube checks automatically fail closed (`ERROR`), never inventing a pass.
- **Windows**: Use WSL (Windows Subsystem for Linux) to run the `npm run pull-the-plug` bash script (`scripts/pull-the-plug.sh`).

---

## Further Reading
For historical logs of the first unattended 6h run (night 17–18 Dec 2026), see [`docs/MORNING-REPORT.md`](docs/MORNING-REPORT.md).
