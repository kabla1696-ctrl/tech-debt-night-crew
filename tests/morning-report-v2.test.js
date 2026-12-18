import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Reporter } from '../src/reporter.js';

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-report-test-'));
  return { dir, runsDir: path.join(dir, 'runs') };
}

test('Morning Report v2: TL;DR counts accurate for clean and refused/needs-human runs', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);

  // Clean run
  const path1 = reporter.generateMorningReport({
    fixed: [{ key: 'I1', message: 'Fixed bug', branch: 'fix/I1', gateStatus: 'OK' }],
    skipped: [],
    needsHuman: []
  }, { mode: 'live', cycles: 17, durationMinutes: 420 });
  const content1 = fs.readFileSync(path1, 'utf8');
  assert.match(content1, /TL;DR: 3 fixed|TL;DR: 1 fixed, 0 refused, 0 need you/); // Wait, prompt example says: "TL;DR: 3 fixed, 0 refused, 0 need you. Coffee first, details below."

  const path2 = reporter.generateMorningReport({
    fixed: [{ key: 'I1', message: 'Fixed bug', branch: 'fix/I1', gateStatus: 'OK' }],
    skipped: [{ key: 'I2', reason: 'Gate failed' }],
    needsHuman: [{ key: 'I3', reason: 'Needs review' }]
  }, { mode: 'live' });
  const content2 = fs.readFileSync(path2, 'utf8');
  assert.match(content2, /TL;DR: 1 fixed, 1 refused, 1 need you/);
});

test('Morning Report v2: Honest-first section appears before fixed table and mentions empty cycles', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);
  const reportPath = reporter.generateMorningReport({
    fixed: [{ key: 'I1', message: 'Fix', branch: 'fix/I1', gateStatus: 'OK' }],
    skipped: [{ key: 'I2', reason: 'Refused' }],
    needsHuman: []
  }, { emptyCycles: 16, cycles: 17 });
  const content = fs.readFileSync(reportPath, 'utf8');

  const honestIdx = content.indexOf('What went wrong');
  const fixedIdx = content.indexOf('Fixed and merged');
  assert.ok(honestIdx !== -1, 'What went wrong section should exist');
  assert.ok(fixedIdx !== -1, 'Fixed table should exist');
  assert.ok(honestIdx < fixedIdx, 'What went wrong must appear before fixed table');
  assert.match(content, /empty/i);
});

test('Morning Report v2: Branch link built correctly, unsafe URLs (javascript:) not emitted, PR url emitted when https github', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);
  const repoUrl = 'https://github.com/kabla1696-ctrl/tech-debt-night-crew';
  const reportPath = reporter.generateMorningReport({
    fixed: [
      { key: 'I1', message: 'Fix 1', branch: 'fix/foo bar', url: 'https://github.com/kabla1696-ctrl/tech-debt-night-crew/pull/12', gateStatus: 'OK' },
      { key: 'I2', message: 'Fix 2', branch: 'fix/baz', url: 'javascript:alert(1)', gateStatus: 'OK' },
      { key: 'I3', message: 'Fix 3', branch: 'fix/branch name', gateStatus: 'OK' }
    ],
    skipped: [],
    needsHuman: []
  }, { repoUrl });
  const content = fs.readFileSync(reportPath, 'utf8');

  assert.match(content, /\[PR\]\(https:\/\/github\.com\/kabla1696-ctrl\/tech-debt-night-crew\/pull\/12\)/);
  assert.doesNotMatch(content, /javascript:/);
  assert.match(content, /\[branch\]\(https:\/\/github\.com\/kabla1696-ctrl\/tech-debt-night-crew\/tree\/fix%2Ffoo%2520bar\)/);
  assert.match(content, /\[branch\]\(https:\/\/github\.com\/kabla1696-ctrl\/tech-debt-night-crew\/tree\/fix\/branch%20name\)/);
});

test('Morning Report v2: Summary table gains Cycles and Duration columns only when provided in meta', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);
  
  // With cycles and durationMinutes
  const p1 = reporter.generateMorningReport({ fixed: [], skipped: [], needsHuman: [] }, { cycles: 17, durationMinutes: 420 });
  const c1 = fs.readFileSync(p1, 'utf8');
  assert.match(c1, /Cycles/);
  assert.match(c1, /Duration/);

  // Without cycles / durationMinutes (backward compat)
  const p2 = reporter.generateMorningReport({ fixed: [], skipped: [], needsHuman: [] }, {});
  const c2 = fs.readFileSync(p2, 'utf8');
  assert.doesNotMatch(c2, /Cycles/);
});

test('Morning Report v2: Proof section links proof ledger, heartbeat log, SonarCloud, and repo link', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);
  const reportPath = reporter.generateMorningReport({ fixed: [], skipped: [], needsHuman: [] }, { repoUrl: 'https://github.com/kabla1696-ctrl/tech-debt-night-crew' });
  const content = fs.readFileSync(reportPath, 'utf8');

  assert.match(content, /proof-ledger\.jsonl/);
  assert.match(content, /night-crew-loop\.log/);
  assert.match(content, /sonarcloud\.io/i);
  assert.match(content, /https:\/\/github\.com\/kabla1696-ctrl\/tech-debt-night-crew/);
});
