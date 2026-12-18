import test from 'node:test';
import assert from 'node:assert';
import { validateExternalTarget, planExternalRun } from '../src/external-target.js';

test('1. valid config normalized correctly', () => {
  const result = validateExternalTarget({
    repoUrl: 'https://github.com/owner/repo.git',
    branchPrefix: 'crew/',
    maxFixesPerNight: 3,
    requireGatePass: true,
    dryRun: false
  });
  assert.strictEqual(result.ok, true);
  assert.deepStrictEqual(result.config, {
    repoUrl: 'https://github.com/owner/repo',
    branchPrefix: 'crew/',
    maxFixesPerNight: 3,
    requireGatePass: true,
    dryRun: false
  });
});

test('2. http rejected', () => {
  const result = validateExternalTarget({
    repoUrl: 'http://github.com/owner/repo',
    requireGatePass: true
  });
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some(e => e.includes('protocol')));
});

test('3. non-github rejected', () => {
  const result = validateExternalTarget({
    repoUrl: 'https://gitlab.com/owner/repo',
    requireGatePass: true
  });
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some(e => e.includes('github.com')));
});

test('4. credential URL rejected', () => {
  const result = validateExternalTarget({
    repoUrl: 'https://token@github.com/owner/repo',
    requireGatePass: true
  });
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some(e => e.includes('credentials')));
});

test('5. requireGatePass false rejected', () => {
  const result = validateExternalTarget({
    repoUrl: 'https://github.com/owner/repo',
    requireGatePass: false
  });
  assert.strictEqual(result.ok, false);
  assert.ok(result.errors.some(e => e.includes('gate pass is not optional')));
});

test('6. maxFixes out of range rejected', () => {
  for (const bad of [0, 21, -5, '10']) {
    const result = validateExternalTarget({
      repoUrl: 'https://github.com/owner/repo',
      maxFixesPerNight: bad,
      requireGatePass: true
    });
    assert.strictEqual(result.ok, false, `maxFixes ${bad} should be rejected`);
  }
});

test('7. plan ordering and cap', () => {
  const config = {
    repoUrl: 'https://github.com/owner/repo',
    branchPrefix: 'night-crew/',
    maxFixesPerNight: 2,
    requireGatePass: true,
    dryRun: true
  };
  const issues = [
    { key: 'MINOR-1', severity: 'MINOR', effortMinutes: 10 },
    { key: 'BLOCKER-1', severity: 'BLOCKER', effortMinutes: 30 },
    { key: 'CRITICAL-1', severity: 'CRITICAL', effortMinutes: 5 }
  ];
  const plan = planExternalRun(config, issues);
  assert.strictEqual(plan.length, 2);
  assert.strictEqual(plan[0].key, 'BLOCKER-1');
  assert.strictEqual(plan[1].key, 'CRITICAL-1');
});

test('8. dry-run action and merge rule present', () => {
  const config = {
    repoUrl: 'https://github.com/owner/repo',
    branchPrefix: 'night-crew/',
    maxFixesPerNight: 5,
    requireGatePass: true,
    dryRun: true
  };
  const issues = [{ key: 'BUG-1', severity: 'MAJOR', effortMinutes: 15 }];
  const plan = planExternalRun(config, issues);
  assert.strictEqual(plan.length, 1);
  assert.strictEqual(plan[0].action, 'dry-run');
  assert.strictEqual(plan[0].mergeRule, 'merge only on explicit SonarQube gate OK');
});

test('9. branch sanitization and input not mutated', () => {
  const config = {
    repoUrl: 'https://github.com/owner/repo',
    branchPrefix: 'night-crew/',
    maxFixesPerNight: 5,
    requireGatePass: true,
    dryRun: false
  };
  const issues = [{ key: 'ISSUE/1#bad space', severity: 'INFO', effortMinutes: 10 }];
  const issuesCopy = JSON.parse(JSON.stringify(issues));
  const plan = planExternalRun(config, issues);
  assert.strictEqual(plan.length, 1);
  assert.strictEqual(plan[0].branch, 'night-crew/ISSUE-1-bad-space');
  assert.strictEqual(plan[0].action, 'fix');
  assert.deepStrictEqual(issues, issuesCopy, 'input issues must not be mutated');
});
