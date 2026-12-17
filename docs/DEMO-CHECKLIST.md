# Timed <=3-Minute Demo Recording Checklist

This checklist guides the recording of a concise, <=3-minute demonstration video of the tech-debt night crew.

## Timing & Structure (Target: < 3 minutes)

| Time Window | Segment | Key Actions & Commands |
| :--- | :--- | :--- |
| **0:00 – 0:30** | **Gate Reject Moment & Preflight** | Show preflight check failing closed when token/gate is missing or invalid. Highlight fail-closed safety.<br>`node src/cli.js run` |
| **0:30 – 1:15** | **Test & Readiness Suite** | Run tests and dry-run readiness checks.<br>`npm test`<br>`node scripts/dry-run-readiness.mjs` |
| **1:15 – 2:00** | **Launching Unattended Loop** | Start the unattended demo run loop and observe initial cycle heartbeats.<br>`npm run loop` |
| **2:00 – 2:30** | **Fault Tolerance & Recovery** | Demonstrate resilience (e.g. running pull-the-plug or inspecting checkpoint recovery ledger).<br>`npm run pull-the-plug`<br>`node src/cli.js report` |
| **2:30 – 3:00** | **Morning Report & Summary** | Show final summary report and explain what counts as success/failure.<br>`npm run report` |
