#!/usr/bin/env bash
# Pull-the-plug proof: SIGKILL the crew mid-run, restart it, and prove from
# the state checkpoint + proof ledger that finished work is NOT redone.
# Runs entirely in a temp sandbox (STATE_FILE/RUNS_DIR); real state.json,
# runs/ and git are never touched. Proof log is copied to runs/.
set -u
cd "$(dirname "$0")/.."

SANDBOX="$(mktemp -d)"
export STATE_FILE="$SANDBOX/state.json"
export RUNS_DIR="$SANDBOX/runs"
export STEP_DELAY_MS=1500
mkdir -p "$RUNS_DIR"
PROOF="runs/pull-the-plug-proof.log"
mkdir -p runs

{
echo "=== Pull-the-plug resilience proof ==="
echo "started: $(date -u +%Y-%m-%dT%H:%M:%SZ)  sandbox: $SANDBOX"
echo "--- Run 1: start crew, SIGKILL mid-run (after ISSUE-001 checkpoint) ---"
node src/cli.js demo &
PID=$!
# Wait until ISSUE-001 is checkpointed (Omega workflow startup time varies),
# then SIGKILL mid-run while the step delay holds the crew between issues.
for _ in $(seq 1 150); do
  if [[ -f "$STATE_FILE" ]] && grep -q '"ISSUE-001"' "$STATE_FILE"; then break; fi
  sleep 0.1
done
kill -9 "$PID" 2>/dev/null
wait "$PID" 2>/dev/null
echo "SIGKILL sent to pid $PID (simulated power loss)"
echo "state checkpoint after kill:"
cat "$STATE_FILE"
echo "--- Run 2: restart crew with the same checkpoint ---"
STEP_DELAY_MS=0 node src/cli.js demo
echo "--- Assertions (from proof ledger, not from console claims) ---"
node -e '
const fs = require("fs");
const lines = fs.readFileSync(process.env.RUNS_DIR + "/proof-ledger.jsonl", "utf8").trim().split("\n").map(JSON.parse);
const count = (key, action) => lines.filter((e) => e.issueKey === key && e.action === action).length;
const checks = [
  ["ISSUE-001 merged exactly once (no redo after kill)", count("ISSUE-001", "merged") === 1],
  ["ISSUE-002 merged exactly once (resumed and finished)", count("ISSUE-002", "merged") === 1],
  ["ISSUE-003 refused exactly once (gate said no)", count("ISSUE-003", "refused") === 1],
];
let ok = true;
for (const [name, pass] of checks) { console.log((pass ? "PASS" : "FAIL") + "  " + name); ok = ok && pass; }
const state = JSON.parse(fs.readFileSync(process.env.STATE_FILE, "utf8"));
const stateOk = state.completedKeys.includes("ISSUE-001") && state.completedKeys.includes("ISSUE-002") && state.skippedKeys.includes("ISSUE-003");
console.log((stateOk ? "PASS" : "FAIL") + "  final checkpoint: completed=" + state.completedKeys.join(",") + " refused=" + state.skippedKeys.join(","));
process.exit(ok && stateOk ? 0 : 1);
'
RESULT=$?
echo "finished: $(date -u +%Y-%m-%dT%H:%M:%SZ)"
if [[ "$RESULT" -eq 0 ]]; then
  echo "PULL-THE-PLUG PROOF: PASS (killed mid-run, resumed, zero redone work)"
else
  echo "PULL-THE-PLUG PROOF: FAIL"
fi
} 2>&1 | tee "$PROOF"
exit "${PIPESTATUS[0]}"
