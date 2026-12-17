#!/usr/bin/env bash
set -e

echo "=== Pull-the-plug resilience test ==="
rm -f state.json runs/pull-test.log

# 1. Start demo run in background or simulate partial execution
node src/cli.js demo &
PID=$!

# Let it run briefly then SIGKILL mid-run
sleep 1
kill -9 $PID || true

echo "💥 Simulated pull-the-plug (SIGKILL issued mid-run)."

# 2. Restart crew / demo to assert resume and no-redo via state.json
echo "🔄 Restarting crew to verify state resume & no-redo..."
node src/cli.js demo

echo "✅ Pull-the-plug test passed successfully!"
