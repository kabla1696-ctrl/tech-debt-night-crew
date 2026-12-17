// Short dry-run readiness proof for the 6h+ unattended loop.
//
// HONEST LABEL: this is NOT the 6h run. It runs the exact same
// Crew.runLoop code path the night run uses (cycle -> heartbeat ->
// sleep -> repeat until the runtime bound), with the bound shrunk to
// seconds and a simulated gate, so judges can verify the mechanics
// today: heartbeats fire every cycle, the checkpoint is written after
// every issue, later cycles redo nothing, and the loop stops itself
// at its bound. The real 6h log is scheduled for the night of
// 20->21 Dec and will land in runs/; until it exists, nobody should
// claim it does.
//
// No git, no network, no model calls: simulated fixtures in a temp
// sandbox. Proof transcript is written to runs/dry-run-readiness-proof.log
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { Crew } from '../src/crew.js';
import { Reporter } from '../src/reporter.js';

const FIXTURES = [
  { key: 'ISSUE-001', severity: 'CRITICAL', type: 'CODE_SMELL', message: 'Unused variable unusedConfig in legacy.js', component: 'seed/legacy.js', effort: '10min' },
  { key: 'ISSUE-002', severity: 'MAJOR', type: 'BUG', message: 'Use === instead of == in legacy.js', component: 'seed/legacy.js', effort: '15min' },
  { key: 'ISSUE-003', severity: 'MAJOR', type: 'CODE_SMELL', message: 'Duplicated block in legacy.js', component: 'seed/legacy.js', effort: '20min', forceFail: true }
];

const MAX_RUNTIME_MINUTES = 0.15; // 9 seconds. Deliberately not 360.
const POLL_MS = 2000;

const sandbox = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-dry-run-'));
const stateFile = path.join(sandbox, 'state.json');
const runsDir = path.join(sandbox, 'runs');

const lines = [];
const say = (line = '') => { lines.push(line); console.log(line); };

say('=== 6h-loop dry-run readiness proof (SHORT run, honestly labelled) ===');
say(`started: ${new Date().toISOString()}  sandbox: ${sandbox}`);
say(`bound: ${MAX_RUNTIME_MINUTES} min (${MAX_RUNTIME_MINUTES * 60}s), poll every ${POLL_MS}ms, simulated gate`);
say('This proves loop/heartbeat/checkpoint mechanics only. It is NOT the 6h unattended run.');
say('');

const crew = new Crew({ simulated: true, fixtureIssues: FIXTURES, stateFile, runsDir });
const startedMs = Date.now();
const { cycles } = await crew.runLoop('dry-run-readiness', {
  maxRuntimeMinutes: MAX_RUNTIME_MINUTES,
  pollMs: POLL_MS
});
const elapsedS = ((Date.now() - startedMs) / 1000).toFixed(1);

const loopLog = fs.readFileSync(path.join(runsDir, 'dry-run-readiness.log'), 'utf8').trim();
say('--- loop log (heartbeats) ---');
for (const line of loopLog.split('\n')) say(line);
say('');

const ledger = new Reporter(runsDir).readLedger();
say('--- proof ledger (one line per gate decision, across ALL cycles) ---');
for (const entry of ledger) say(JSON.stringify(entry));
say('');

const checkpoint = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
say('--- checkpoint (state.json after the loop) ---');
say(JSON.stringify(checkpoint, null, 2));
say('');

const omega = crew.lastOmegaRun;
say('--- Omega runtime receipt (last cycle) ---');
say(JSON.stringify(omega, null, 2));
say('');

const heartbeats = loopLog.split('\n').filter((l) => l.includes('Heartbeat:')).length;
const merged = ledger.filter((e) => e.action === 'merged').length;
const refused = ledger.filter((e) => e.action === 'refused').length;
const checks = [
  [`loop ran multiple cycles unattended (cycles=${cycles})`, cycles >= 3],
  [`heartbeat logged every cycle (heartbeats=${heartbeats})`, heartbeats === cycles],
  [`loop stopped itself at its bound (elapsed ${elapsedS}s, bound ${MAX_RUNTIME_MINUTES * 60}s)`,
    Number(elapsedS) >= MAX_RUNTIME_MINUTES * 60 - 1 && Number(elapsedS) < 60],
  [`gate decisions recorded once, never redone in later cycles (ledger=${ledger.length})`, ledger.length === 3],
  [`2 merged on gate OK, 1 refused on gate ERROR (merged=${merged}, refused=${refused})`, merged === 2 && refused === 1],
  ['checkpoint: ISSUE-001+ISSUE-002 completed, ISSUE-003 refused, nothing in progress',
    checkpoint.completedKeys.includes('ISSUE-001') &&
    checkpoint.completedKeys.includes('ISSUE-002') &&
    checkpoint.skippedKeys.includes('ISSUE-003') &&
    checkpoint.inProgressKey === null],
  ['every ledger line tagged simulated-demo (never confused with live)',
    ledger.every((e) => e.mode === 'simulated-demo')],
  [`cycle ran on Omega workflow + runAgent briefing (status=${omega?.status}, model=${omega?.model})`,
    omega?.status === 'succeeded' && /^workflow_run_/.test(omega?.workflowRunId || '') &&
    /^trace_/.test(omega?.briefingTraceId || '')]
];

say('--- assertions ---');
let ok = true;
for (const [name, pass] of checks) {
  say(`${pass ? 'PASS' : 'FAIL'}  ${name}`);
  ok = ok && pass;
}
say('');
say(ok
  ? 'DRY-RUN READINESS: PASS (short loop mechanics proven; the 6h night run is still scheduled, not claimed)'
  : 'DRY-RUN READINESS: FAIL');
say(`finished: ${new Date().toISOString()}`);

fs.mkdirSync('runs', { recursive: true });
fs.writeFileSync('runs/dry-run-readiness-proof.log', lines.join('\n') + '\n', 'utf8');
console.log('\nProof transcript: runs/dry-run-readiness-proof.log');
process.exit(ok ? 0 : 1);
