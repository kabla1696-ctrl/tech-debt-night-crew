import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { Gatekeeper } from '../src/gatekeeper.js';
import { SonarClient } from '../src/sonar.js';
import { StateManager } from '../src/state.js';
import { Reporter } from '../src/reporter.js';
import { Scout } from '../src/scout.js';
import { Crew } from '../src/crew.js';

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-failclosed-'));
  return { dir, stateFile: path.join(dir, 'state.json'), runsDir: path.join(dir, 'runs') };
}

const LIVE = { DRY_RUN: false, SONAR_PROJECT: 'x', GATE_POLL_ATTEMPTS: 3, GATE_POLL_SECONDS: 0, REPO_DIR: fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-repo-')) };

test('Gatekeeper live path refuses WARN and NONE, not just ERROR', async () => {
  for (const status of ['WARN', 'NONE', 'ERROR']) {
    const stubSonar = { getQualityGateStatus: async () => ({ status }) };
    const gatekeeper = new Gatekeeper(LIVE, stubSonar);
    const result = await gatekeeper.evaluateAndMerge({ key: 'I1' }, 'fix/I1', false);
    assert.strictEqual(result.passed, false, `${status} must not merge`);
    assert.strictEqual(result.action, 'refused');
    assert.match(result.message, /REFUSED/);
  }
});

test('Gate polling retries a not-yet-ready gate, then accepts explicit OK', async () => {
  const sequence = [{ status: 'NONE' }, { status: 'NONE' }, { status: 'OK' }];
  let calls = 0;
  const stubSonar = { getQualityGateStatus: async () => sequence[calls++] };
  const gatekeeper = new Gatekeeper(LIVE, stubSonar);
  const gate = await gatekeeper.pollGate({ key: 'I2' });
  assert.strictEqual(gate.status, 'OK');
  assert.strictEqual(calls, 3);
});

test('Gate polling gives up after the attempt bound and still refuses', async () => {
  let calls = 0;
  const stubSonar = {
    getQualityGateStatus: async () => { calls++; return { status: 'ERROR', error: 'boom' }; }
  };
  const gatekeeper = new Gatekeeper(LIVE, stubSonar);
  const result = await gatekeeper.evaluateAndMerge({ key: 'I3' }, 'fix/I3', false);
  assert.strictEqual(calls, 3);
  assert.strictEqual(result.passed, false);
  assert.strictEqual(result.action, 'refused');
});

test('Missing-token gate short-circuits polling (waiting cannot fix it)', async () => {
  let calls = 0;
  const stubSonar = {
    getQualityGateStatus: async () => { calls++; return { status: 'ERROR', error: 'No SONAR_TOKEN provided' }; }
  };
  const gatekeeper = new Gatekeeper(LIVE, stubSonar);
  const gate = await gatekeeper.pollGate({ key: 'I4' });
  assert.strictEqual(gate.status, 'ERROR');
  assert.strictEqual(calls, 1);
});

test('SONAR_PUBLIC_READ enables public read without token and omits Authorization header', async () => {
  let capturedHeaders = null;
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, opts) => {
    capturedHeaders = opts.headers;
    return {
      ok: true,
      json: async () => ({ projectStatus: { status: 'OK', conditions: [] } })
    };
  };
  try {
    const sonar = new SonarClient({ SONAR_TOKEN: '', SONAR_PUBLIC_READ: true, SONAR_PROJECT: 'pub-proj' });
    const status = await sonar.getQualityGateStatus();
    assert.strictEqual(status.status, 'OK');
    assert.ok(capturedHeaders);
    assert.strictEqual(capturedHeaders.Authorization, undefined);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('SONAR_PUBLIC_READ HTTP 500 still yields gate ERROR (fail-closed)', async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async () => {
    return {
      ok: false,
      status: 500,
      text: async () => 'Internal Server Error'
    };
  };
  try {
    const sonar = new SonarClient({ SONAR_TOKEN: '', SONAR_PUBLIC_READ: true, SONAR_PROJECT: 'pub-proj' });
    const status = await sonar.getQualityGateStatus();
    assert.strictEqual(status.status, 'ERROR');
    assert.match(status.error, /status 500/);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('Default no-token without public-read still throws No SONAR_TOKEN provided', async () => {
  const sonar = new SonarClient({ SONAR_TOKEN: '', SONAR_PUBLIC_READ: false, SONAR_PROJECT: 'proj' });
  await assert.rejects(async () => {
    await sonar.fetchApi('issues/search');
  }, /No SONAR_TOKEN provided/);
});

test('Sonar client fails closed on missing status and on API exceptions', async () => {
  const sonar = new SonarClient({ SONAR_PROJECT: 'x' });
  sonar.fetchApi = async () => ({ projectStatus: {} });
  assert.strictEqual((await sonar.getQualityGateStatus()).status, 'ERROR');
  sonar.fetchApi = async () => { throw new Error('SonarQube API request timeout'); };
  const gate = await sonar.getQualityGateStatus();
  assert.strictEqual(gate.status, 'ERROR');
  assert.match(gate.error, /timeout/);
});

test('Live cycle with unreachable Sonar merges nothing and still reports', async () => {
  const { dir, stateFile, runsDir } = sandbox();
  const sonar = {
    searchOpenIssues: async () => { throw new Error('No SONAR_TOKEN provided'); },
    getQualityGateStatus: async () => ({ status: 'ERROR', error: 'No SONAR_TOKEN provided' })
  };
  const crew = new Crew({ simulated: false, sonar, stateFile, runsDir, config: { REPO_DIR: dir } });
  const results = await crew.runCycle('live-no-token');
  assert.deepStrictEqual(results, { fixed: [], skipped: [], needsHuman: [] });
  assert.strictEqual(new Reporter(runsDir).readLedger().length, 0);
  const report = fs.readFileSync(path.join(runsDir, 'morning-report.md'), 'utf8');
  assert.match(report, /Nothing merged/);
});

test('Corrupt checkpoint does not crash resume; it restarts clean', () => {
  const { stateFile } = sandbox();
  fs.writeFileSync(stateFile, 'not json{{{', 'utf8');
  const state = new StateManager(stateFile);
  assert.strictEqual(state.isDone('ISSUE-001'), false);
  assert.strictEqual(state.load().inProgressKey, null);
  state.markCompleted('ISSUE-001', { branch: 'fix/ISSUE-001' });
  assert.strictEqual(new StateManager(stateFile).isDone('ISSUE-001'), true);
});

test('Proof ledger reader skips a torn line instead of losing the ledger', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);
  reporter.appendProofLedger({ runId: 'r1', mode: 'live', issueKey: 'A', action: 'merged', gateStatus: 'OK' });
  fs.appendFileSync(path.join(runsDir, 'proof-ledger.jsonl'), '{"torn":', 'utf8');
  const entries = reporter.readLedger();
  assert.strictEqual(entries.length, 1);
  assert.strictEqual(entries[0].issueKey, 'A');
});

test('Live Gatekeeper refusal leaves process.cwd() git branch unchanged', async () => {
  const { dir } = sandbox();
  const repoDir = path.join(dir, 'repo');
  fs.mkdirSync(repoDir, { recursive: true });
  const gitRepo = (args) => execFileSync('/usr/bin/git', args, { cwd: repoDir, encoding: 'utf8' });
  gitRepo(['init', '-b', 'main']);
  gitRepo(['config', 'user.email', 'crew@example.invalid']);
  gitRepo(['config', 'user.name', 'Night Crew Test']);
  fs.writeFileSync(path.join(repoDir, 'sentinel.txt'), 'hello\n', 'utf8');
  gitRepo(['add', '-A']);
  gitRepo(['commit', '-m', 'init']);

  const origBranch = execFileSync('/usr/bin/git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
  const stubSonar = { getQualityGateStatus: async () => ({ status: 'ERROR' }) };
  const gatekeeper = new Gatekeeper({ DRY_RUN: false, SONAR_PROJECT: 'x', REPO_DIR: repoDir }, stubSonar);
  const result = await gatekeeper.evaluateAndMerge({ key: 'REG-1' }, 'fix/REG-1', false);

  assert.strictEqual(result.passed, false);
  assert.strictEqual(result.action, 'refused');

  const currentBranch = execFileSync('/usr/bin/git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim();
  assert.strictEqual(currentBranch, origBranch);
  assert.ok(fs.existsSync(path.join(repoDir, 'sentinel.txt')));
});

test('Max-fixes deferral keeps the issue queued, never marks it done', async () => {
  const { dir, stateFile, runsDir } = sandbox();
  const fixtureIssues = [
    { key: 'D-1', severity: 'CRITICAL', type: 'BUG', message: 'one', effort: '10min' },
    { key: 'D-2', severity: 'MAJOR', type: 'BUG', message: 'two', effort: '10min' }
  ];
  const crew = new Crew({
    simulated: true, fixtureIssues, stateFile, runsDir, config: { MAX_FIXES: 1, REPO_DIR: dir }
  });
  const results = await crew.runCycle('deferral');
  assert.strictEqual(results.fixed.length, 1);
  assert.match(results.skipped[0].reason, /Deferred/);
  assert.strictEqual(new StateManager(stateFile).isDone('D-2'), false);
});

test('Short loop: heartbeats every cycle, checkpoint holds, nothing redone', async () => {
  const { stateFile, runsDir } = sandbox();
  const fixtureIssues = [
    { key: 'L-1', severity: 'CRITICAL', type: 'BUG', message: 'one', effort: '10min' },
    { key: 'L-2', severity: 'MAJOR', type: 'CODE_SMELL', message: 'two', effort: '10min', forceFail: true }
  ];
  const crew = new Crew({ simulated: true, fixtureIssues, stateFile, runsDir });
  const { cycles } = await crew.runLoop('short-loop', { maxRuntimeMinutes: 0.03, pollMs: 200 });
  assert.ok(cycles >= 3, `expected several cycles, got ${cycles}`);
  const log = fs.readFileSync(path.join(runsDir, 'short-loop.log'), 'utf8');
  const heartbeats = log.split('\n').filter((l) => l.includes('Heartbeat:')).length;
  assert.strictEqual(heartbeats, cycles);
  const ledger = new Reporter(runsDir).readLedger();
  assert.strictEqual(ledger.length, 2, 'later cycles must not redo finished work');
  const state = new StateManager(stateFile).load();
  assert.deepStrictEqual(state.completedKeys, ['L-1']);
  assert.deepStrictEqual(state.skippedKeys, ['L-2']);
  assert.strictEqual(state.inProgressKey, null);
});

test('Stop request ends the loop with checkpoint intact', async () => {
  const { stateFile, runsDir } = sandbox();
  const crew = new Crew({ simulated: true, fixtureIssues: [], stateFile, runsDir });
  crew.requestStop();
  const { cycles } = await crew.runLoop('stopped-loop', { maxRuntimeMinutes: 1, pollMs: 10 });
  assert.strictEqual(cycles, 0);
  const log = fs.readFileSync(path.join(runsDir, 'stopped-loop.log'), 'utf8');
  assert.match(log, /stop requested, checkpoint saved/);
});

test('Scout effort parsing handles hours and days', () => {
  const scout = new Scout();
  assert.strictEqual(scout.parseEffort('2h'), 120);
  assert.strictEqual(scout.parseEffort('1d'), 440);
  assert.strictEqual(scout.parseEffort('30min'), 30);
  assert.strictEqual(scout.parseEffort(null), 15);
});
