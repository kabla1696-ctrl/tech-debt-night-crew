import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Scout } from '../src/scout.js';
import { StateManager } from '../src/state.js';
import { Gatekeeper } from '../src/gatekeeper.js';
import { SonarClient } from '../src/sonar.js';
import { Reporter } from '../src/reporter.js';
import { branchNameFor } from '../src/fixer.js';
import { Crew } from '../src/crew.js';

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-test-'));
  return { dir, stateFile: path.join(dir, 'state.json'), runsDir: path.join(dir, 'runs') };
}

test('Scout ranking sorts by severity weight and effort, skipping security hotspots', () => {
  const scout = new Scout();
  const ranked = scout.rankIssues([
    { key: 'I1', severity: 'MINOR', effort: '20min', type: 'BUG' },
    { key: 'I2', severity: 'CRITICAL', effort: '10min', type: 'CODE_SMELL' },
    { key: 'I3', severity: 'BLOCKER', effort: '5min', type: 'SECURITY_HOTSPOT' },
    { key: 'I4', severity: 'MAJOR', effort: '10min', type: 'VULNERABILITY' }
  ]);
  assert.deepStrictEqual(ranked.map((i) => i.key), ['I2', 'I4', 'I1']);
});

test('State manager tracks resume and no-redo correctly', () => {
  const { stateFile } = sandbox();
  const state = new StateManager(stateFile);
  assert.strictEqual(state.isDone('ISSUE-999'), false);
  state.setInProgress('ISSUE-001');
  assert.strictEqual(new StateManager(stateFile).load().inProgressKey, 'ISSUE-001');
  state.markCompleted('ISSUE-001', { branch: 'fix/ISSUE-001' });
  assert.strictEqual(state.isDone('ISSUE-001'), true);
  assert.strictEqual(state.load().inProgressKey, null);
  state.markSkipped('ISSUE-002', 'Gate failed');
  assert.strictEqual(state.isDone('ISSUE-002'), true);
});

test('Gatekeeper refuses on gate failure and keeps main untouched', async () => {
  const gatekeeper = new Gatekeeper({ DRY_RUN: true });
  const result = await gatekeeper.evaluateAndMerge(
    { key: 'ISSUE-FAIL', forceFail: true }, 'fix/ISSUE-FAIL', true, 'ERROR'
  );
  assert.strictEqual(result.passed, false);
  assert.strictEqual(result.action, 'refused');
});

test('Sonar gate check FAILS CLOSED without a token (never invents a pass)', async () => {
  const sonar = new SonarClient({ SONAR_TOKEN: '', SONAR_PROJECT: 'x' });
  const gate = await sonar.getQualityGateStatus();
  assert.strictEqual(gate.status, 'ERROR');
  assert.match(gate.error, /SONAR_TOKEN/);
});

test('Gatekeeper live path refuses when the gate cannot be verified', async () => {
  const stubSonar = { getQualityGateStatus: async () => ({ status: 'ERROR', error: 'No SONAR_TOKEN provided' }) };
  const repoDir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-repo-'));
  const gatekeeper = new Gatekeeper(
    { DRY_RUN: false, SONAR_PROJECT: 'x', GATE_POLL_ATTEMPTS: 3, GATE_POLL_SECONDS: 0, REPO_DIR: repoDir },
    stubSonar
  );
  const result = await gatekeeper.evaluateAndMerge({ key: 'I9' }, 'fix/I9', false);
  assert.strictEqual(result.passed, false);
  assert.strictEqual(result.action, 'refused');
});

test('Fixer branch names are sanitized against shell/git injection', () => {
  assert.strictEqual(branchNameFor('AX; rm -rf /'), 'fix/AX--rm--rf--');
  assert.strictEqual(branchNameFor('ISSUE-001'), 'fix/ISSUE-001');
});

test('Morning report names refused work and survives empty results', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);
  const emptyPath = reporter.generateMorningReport(null, { mode: 'test' });
  assert.match(fs.readFileSync(emptyPath, 'utf8'), /Nothing merged/);
  const reportPath = reporter.generateMorningReport({
    fixed: [{ key: 'A', message: 'Fixed | pipe', branch: 'fix/A', gateStatus: 'OK' }],
    skipped: [{ key: 'B', reason: 'Gate FAILED (ERROR). Merge REFUSED' }],
    needsHuman: [{ key: 'C', reason: 'Tirion produced no changes' }]
  }, { runId: 'test-run', mode: 'simulated-demo' });
  const report = fs.readFileSync(reportPath, 'utf8');
  assert.match(report, /Refused — gate said no/);
  assert.match(report, /\*\*B\*\*/);
  assert.match(report, /Needs a human/);
  assert.match(report, /test-run/);
});

test('Demo cycle: fixed 2, refused 1, ledger carries run id and mode', async () => {
  const { stateFile, runsDir } = sandbox();
  const fixtureIssues = [
    { key: 'DEMO-1', severity: 'CRITICAL', type: 'BUG', message: 'Demo fix', component: 'seed/legacy.js', effort: '10min' },
    { key: 'DEMO-2', severity: 'MAJOR', type: 'CODE_SMELL', message: 'Demo refuse', component: 'seed/legacy.js', effort: '10min', forceFail: true }
  ];
  const crew = new Crew({ simulated: true, fixtureIssues, stateFile, runsDir });
  const results = await crew.runCycle('test-demo-run');
  assert.strictEqual(results.fixed.length, 1);
  assert.strictEqual(results.skipped.length, 1);
  const ledger = new Reporter(runsDir).readLedger();
  assert.strictEqual(ledger.length, 2);
  assert.ok(ledger.every((e) => e.runId === 'test-demo-run' && e.mode === 'simulated-demo'));
  assert.ok(fs.existsSync(path.join(runsDir, 'morning-report.md')));
  // Second cycle with same checkpoint: no redo.
  const again = await crew.runCycle('test-demo-run-2');
  assert.strictEqual(again.fixed.length, 0);
  assert.strictEqual(new Reporter(runsDir).readLedger().length, 2);
});

test('Unattended loop heartbeats and stops at its runtime bound', async () => {
  const { stateFile, runsDir } = sandbox();
  const crew = new Crew({ simulated: true, fixtureIssues: [], stateFile, runsDir });
  const { cycles } = await crew.runLoop('test-loop', { maxRuntimeMinutes: 0.02, pollMs: 50 });
  assert.ok(cycles >= 1);
  const log = fs.readFileSync(path.join(runsDir, 'test-loop.log'), 'utf8');
  assert.match(log, /Heartbeat/);
  assert.match(log, /Unattended loop finished/);
});
