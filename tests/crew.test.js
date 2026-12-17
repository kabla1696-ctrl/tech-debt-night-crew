import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import { Scout } from '../src/scout.js';
import { StateManager } from '../src/state.js';
import { Gatekeeper } from '../src/gatekeeper.js';
import { Crew } from '../src/crew.js';

test('Scout ranking sorts by severity weight and effort, skipping security hotspots', () => {
  const scout = new Scout();
  const issues = [
    { key: 'I1', severity: 'MINOR', effort: '20min', type: 'BUG' },
    { key: 'I2', severity: 'CRITICAL', effort: '10min', type: 'CODE_SMELL' },
    { key: 'I3', severity: 'BLOCKER', effort: '5min', type: 'SECURITY_HOTSPOT' }, // should be skipped
    { key: 'I4', severity: 'MAJOR', effort: '10min', type: 'VULNERABILITY' }
  ];

  const ranked = scout.rankIssues(issues);
  assert.strictEqual(ranked.length, 3);
  assert.strictEqual(ranked[0].key, 'I2'); // CRITICAL / 10min -> score 7.5
  assert.strictEqual(ranked[1].key, 'I4'); // MAJOR (50) / 10min -> score 5.0
  assert.strictEqual(ranked[2].key, 'I1'); // MINOR (25) / 20min -> score 1.25
});

test('State manager tracks resume and no-redo correctly', () => {
  const testStateFile = 'test-state.json';
  if (fs.existsSync(testStateFile)) fs.unlinkSync(testStateFile);

  const stateManager = new StateManager(testStateFile);
  assert.strictEqual(stateManager.isDone('ISSUE-999'), false);

  stateManager.markCompleted('ISSUE-001', { branch: 'fix/ISSUE-001' });
  assert.strictEqual(stateManager.isDone('ISSUE-001'), true);

  stateManager.markSkipped('ISSUE-002', 'Gate failed');
  assert.strictEqual(stateManager.isDone('ISSUE-002'), true);

  if (fs.existsSync(testStateFile)) fs.unlinkSync(testStateFile);
});

test('Gatekeeper never merges on quality gate failure or error status', async () => {
  const gatekeeper = new Gatekeeper({ DRY_RUN: true });
  const issue = { key: 'ISSUE-FAIL', forceFail: true };
  const result = await gatekeeper.evaluateAndMerge(issue, 'fix/ISSUE-FAIL', true, 'ERROR');

  assert.strictEqual(result.passed, false);
  assert.strictEqual(result.action, 'reverted');
});

test('Demo end-to-end execution runs successfully and produces proof ledger and morning report', async () => {
  const testStateFile = 'test-demo-state.json';
  if (fs.existsSync(testStateFile)) fs.unlinkSync(testStateFile);

  const fixtureIssues = [
    {
      key: 'DEMO-1',
      severity: 'CRITICAL',
      type: 'BUG',
      message: 'Demo fix test',
      component: 'seed/legacy.js',
      effort: '10min'
    }
  ];

  const crew = new Crew({ simulated: true, fixtureIssues });
  crew.state = new StateManager(testStateFile);
  const results = await crew.runCycle('test-demo-run');

  assert.strictEqual(results.fixed.length, 1);
  assert.strictEqual(results.fixed[0].key, 'DEMO-1');

  assert.ok(fs.existsSync('runs/morning-report.md'));
  assert.ok(fs.existsSync('runs/proof-ledger.jsonl'));

  if (fs.existsSync(testStateFile)) fs.unlinkSync(testStateFile);
});
