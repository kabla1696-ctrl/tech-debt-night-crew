import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { Crew } from '../src/crew.js';
import { Fixer } from '../src/fixer.js';
import { Gatekeeper } from '../src/gatekeeper.js';
import { Reporter } from '../src/reporter.js';
import { OmegaCrewRunner, loadOmegaSpecs } from '../src/omega-crew.js';

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-omega-'));
  return { dir, stateFile: path.join(dir, 'state.json'), runsDir: path.join(dir, 'runs') };
}

const FIXTURES = [
  { key: 'OMEGA-1', severity: 'CRITICAL', type: 'BUG', message: 'Demo fix', component: 'seed/legacy.js', effort: '10min' },
  { key: 'OMEGA-2', severity: 'MAJOR', type: 'CODE_SMELL', message: 'Demo refuse', component: 'seed/legacy.js', effort: '10min', forceFail: true }
];

test('Cycle runs on the real Omega runtime: runAgent briefing + workflow steps, echo model, no network', async () => {
  const { stateFile, runsDir } = sandbox();
  const crew = new Crew({ simulated: true, fixtureIssues: FIXTURES, stateFile, runsDir });
  const results = await crew.runCycle('omega-proof-run');
  assert.strictEqual(results.fixed.length, 1);
  assert.strictEqual(results.skipped.length, 1);

  const omega = crew.lastOmegaRun;
  assert.ok(omega, 'crew must record the Omega run receipt');
  assert.strictEqual(omega.model, 'echo', 'bounded default: built-in echo provider, no API key or spend');
  assert.strictEqual(omega.status, 'succeeded');
  assert.match(omega.workflowRunId, /^workflow_run_/);
  assert.match(omega.traceId, /^trace_/);
  assert.match(omega.briefingTraceId, /^trace_/);
  assert.match(omega.briefingContent, /omega-proof-run/);
  assert.deepStrictEqual(
    omega.agents.sort(),
    ['crew-orchestrator', 'fixer-agent', 'gatekeeper-agent', 'reporter-agent', 'scout-agent']
  );
  assert.deepStrictEqual(
    omega.steps.map((s) => s.nodeId),
    ['input', 'scout', 'process_issues', 'reporter', 'output']
  );
  assert.ok(omega.steps.every((s) => s.status === 'succeeded'));
  assert.strictEqual(omega.steps.find((s) => s.nodeId === 'process_issues').kind, 'map');
  assert.ok(omega.checkpoints >= 5, `expected workflow checkpoints, got ${omega.checkpoints}`);
  for (const node of ['scout', 'process_issues', 'reporter']) {
    assert.ok(
      omega.events.includes(`workflow.step.finished:${node}`),
      `missing Omega event for ${node}: ${omega.events.join(', ')}`
    );
  }
  const log = fs.readFileSync(path.join(runsDir, 'omega-proof-run.log'), 'utf8');
  assert.match(log, /Omega orchestrator briefing via runAgent/);
  assert.match(log, /Omega workflow workflow_run_\S+ succeeded/);
});

test('Omega agents are built from omega/ specs with their real tools', () => {
  const specs = loadOmegaSpecs();
  assert.deepStrictEqual(specs.scout.tools, ['scout_rank']);
  assert.deepStrictEqual(specs.gatekeeper.tools, ['gatekeeper_evaluate']);

  const runner = new OmegaCrewRunner({ OMEGA_MODEL: 'echo' });
  const tools = runner.buildTools({});
  const agents = runner.buildAgents(tools);
  assert.strictEqual(agents.scout.spec.id, 'scout-agent');
  assert.strictEqual(agents.scout.spec.model, 'echo');
  assert.strictEqual(agents.scout.spec.metadata.specModel, 'gemini-2.5-flash');
  assert.deepStrictEqual(agents.scout.tools.map((t) => t.name), ['scout_rank']);
  assert.deepStrictEqual(agents.fixer.tools.map((t) => t.name), ['fixer_fix']);
  assert.deepStrictEqual(agents.gatekeeper.tools.map((t) => t.name), ['gatekeeper_evaluate']);
  assert.deepStrictEqual(agents.reporter.tools.map((t) => t.name), ['reporter_report']);
  assert.deepStrictEqual(agents.orchestrator.tools, []);
});

test('Fail-closed gate still refuses inside the Omega workflow (live path, gate ERROR)', async () => {
  const { stateFile, runsDir } = sandbox();
  const sonar = {
    searchOpenIssues: async () => [
      { key: 'LIVE-1', severity: 'CRITICAL', type: 'BUG', message: 'live issue', effort: '10min' }
    ],
    getQualityGateStatus: async () => ({ status: 'ERROR', error: 'No SONAR_TOKEN provided' })
  };
  const fixer = { fixIssue: async () => ({ success: true, branch: 'fix/LIVE-1' }) };
  const gatekeeper = new Gatekeeper(
    { DRY_RUN: false, SONAR_PROJECT: 'x', GATE_POLL_ATTEMPTS: 3, GATE_POLL_SECONDS: 0 },
    sonar
  );
  const crew = new Crew({ simulated: false, sonar, fixer, gatekeeper, stateFile, runsDir });
  const results = await crew.runCycle('omega-live-refused');
  assert.strictEqual(crew.lastOmegaRun.status, 'succeeded');
  assert.strictEqual(results.fixed.length, 0, 'nothing merges without explicit gate OK');
  assert.strictEqual(results.skipped.length, 1);
  const ledger = new Reporter(runsDir).readLedger();
  assert.strictEqual(ledger.length, 1);
  assert.strictEqual(ledger[0].action, 'refused');
  assert.strictEqual(ledger[0].gateStatus, 'ERROR');
});

test('Fixer handles auto-commit on fix branch, auto-commit on main, and no changes', async (t) => {
  await t.test('auto-commit on fix branch accepted', async () => {
    const { dir } = sandbox();
    const repo = path.join(dir, 'repo');
    fs.mkdirSync(repo, { recursive: true });
    const git = (args) => execFileSync('/usr/bin/git', args, { cwd: repo, encoding: 'utf8' });
    git(['init', '-b', 'main']);
    git(['config', 'user.email', 'crew@example.invalid']);
    git(['config', 'user.name', 'Night Crew Test']);
    fs.writeFileSync(path.join(repo, 'seed.txt'), 'before\n', 'utf8');
    git(['add', '-A']);
    git(['commit', '-m', 'seed']);

    const fakeTirion = path.join(dir, 'fake-tirion.sh');
    fs.writeFileSync(fakeTirion, '#!/bin/sh\necho committed-by-tirion > tirion.txt\ngit add tirion.txt\ngit commit -m "Tirion direct commit"\n', 'utf8');
    fs.chmodSync(fakeTirion, 0o755);

    const previousCwd = process.cwd();
    process.chdir(repo);
    try {
      const fixer = new Fixer({ DRY_RUN: false, TIRION_BIN: fakeTirion });
      const result = await fixer.fixIssue({ key: 'SUB-1', message: 'fix', component: 'seed.txt' }, false);
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.branch, 'fix/SUB-1');
      assert.match(git(['log', '--oneline', '-1']), /Tirion direct commit/);
      assert.strictEqual(git(['rev-parse', '--abbrev-ref', 'HEAD']).trim(), 'fix/SUB-1');
    } finally {
      process.chdir(previousCwd);
    }
  });

  await t.test('auto-commit on main moved to fix branch with main restored', async () => {
    const { dir } = sandbox();
    const repo = path.join(dir, 'repo');
    fs.mkdirSync(repo, { recursive: true });
    const git = (args) => execFileSync('/usr/bin/git', args, { cwd: repo, encoding: 'utf8' });
    git(['init', '-b', 'main']);
    git(['config', 'user.email', 'crew@example.invalid']);
    git(['config', 'user.name', 'Night Crew Test']);
    fs.writeFileSync(path.join(repo, 'seed.txt'), 'before\n', 'utf8');
    git(['add', '-A']);
    git(['commit', '-m', 'seed']);
    const preHead = git(['rev-parse', 'HEAD']).trim();

    const fakeTirion = path.join(dir, 'fake-tirion.sh');
    fs.writeFileSync(fakeTirion, '#!/bin/sh\necho main-commit > main.txt\ngit add main.txt\ngit commit -m "Committed on main"\n', 'utf8');
    fs.chmodSync(fakeTirion, 0o755);

    const previousCwd = process.cwd();
    process.chdir(repo);
    try {
      const fixer = new Fixer({ DRY_RUN: false, TIRION_BIN: fakeTirion });
      const result = await fixer.fixIssue({ key: 'SUB-2', message: 'fix main commit', component: 'seed.txt' }, false);
      assert.strictEqual(result.success, true);
      assert.strictEqual(result.branch, 'fix/SUB-2');
      assert.strictEqual(git(['rev-parse', '--abbrev-ref', 'HEAD']).trim(), 'fix/SUB-2');
      assert.match(git(['log', '--oneline', '-1']), /Committed on main/);

      git(['checkout', 'main']);
      assert.strictEqual(git(['rev-parse', 'HEAD']).trim(), preHead);
    } finally {
      process.chdir(previousCwd);
    }
  });

  await t.test('truly no changes still fails', async () => {
    const { dir } = sandbox();
    const repo = path.join(dir, 'repo');
    fs.mkdirSync(repo, { recursive: true });
    const git = (args) => execFileSync('/usr/bin/git', args, { cwd: repo, encoding: 'utf8' });
    git(['init', '-b', 'main']);
    git(['config', 'user.email', 'crew@example.invalid']);
    git(['config', 'user.name', 'Night Crew Test']);
    fs.writeFileSync(path.join(repo, 'seed.txt'), 'before\n', 'utf8');
    git(['add', '-A']);
    git(['commit', '-m', 'seed']);

    const fakeTirion = path.join(dir, 'fake-tirion.sh');
    fs.writeFileSync(fakeTirion, '#!/bin/sh\nexit 0\n', 'utf8');
    fs.chmodSync(fakeTirion, 0o755);

    const previousCwd = process.cwd();
    process.chdir(repo);
    try {
      const fixer = new Fixer({ DRY_RUN: false, TIRION_BIN: fakeTirion });
      const result = await fixer.fixIssue({ key: 'SUB-3', message: 'no changes', component: 'seed.txt' }, false);
      assert.strictEqual(result.success, false);
      assert.match(result.error, /Tirion produced no changes/);
      assert.strictEqual(git(['rev-parse', '--abbrev-ref', 'HEAD']).trim(), 'main');
    } finally {
      process.chdir(previousCwd);
    }
  });
});

test('Fixer runs Tirion through Omega CommandSubagentRunner (sandboxed, allowlisted)', async () => {
  const { dir } = sandbox();
  const repo = path.join(dir, 'repo');
  fs.mkdirSync(repo, { recursive: true });
  const git = (args) => execFileSync('/usr/bin/git', args, { cwd: repo, encoding: 'utf8' });
  git(['init', '-b', 'main']);
  git(['config', 'user.email', 'crew@example.invalid']);
  git(['config', 'user.name', 'Night Crew Test']);
  fs.writeFileSync(path.join(repo, 'seed.txt'), 'before\n', 'utf8');
  git(['add', '-A']);
  git(['commit', '-m', 'seed']);

  // Fake Tirion: ignores its bounded flags, makes one change, exits 0.
  const fakeTirion = path.join(dir, 'fake-tirion.sh');
  fs.writeFileSync(fakeTirion, '#!/bin/sh\necho fixed > fixed.txt\necho tirion-ok\n', 'utf8');
  fs.chmodSync(fakeTirion, 0o755);

  const previousCwd = process.cwd();
  process.chdir(repo);
  try {
    const fixer = new Fixer({ DRY_RUN: false, TIRION_BIN: fakeTirion });
    const result = await fixer.fixIssue(
      { key: 'SUB-1', message: 'fix the thing', component: 'seed.txt' },
      false
    );
    assert.strictEqual(result.success, true, result.error || 'fixer should succeed');
    assert.strictEqual(result.branch, 'fix/SUB-1');
    assert.ok(fixer.lastSubagentRun, 'subagent receipt must be recorded');
    assert.strictEqual(fixer.lastSubagentRun.profileId, 'tirion-fixer');
    assert.strictEqual(fixer.lastSubagentRun.status, 'succeeded');
    assert.strictEqual(fixer.lastSubagentRun.exitCode, 0);
    assert.match(git(['log', '--oneline', '-1']), /Fix SUB-1/);
    assert.strictEqual(fs.readFileSync(path.join(repo, 'fixed.txt'), 'utf8').trim(), 'fixed');
  } finally {
    process.chdir(previousCwd);
  }
});
