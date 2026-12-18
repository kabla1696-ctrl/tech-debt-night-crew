import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { SonarClient } from '../src/sonar.js';
import { Reporter } from '../src/reporter.js';
import { loadConfig } from '../src/config.js';

function sandbox() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sonar-coverage-'));
  return { dir, runsDir: path.join(dir, 'runs') };
}

// 1. SonarClient tests: mock global fetch
test('SonarClient throws error when SONAR_TOKEN is missing', async () => {
  const client = new SonarClient({ SONAR_TOKEN: '', SONAR_PROJECT: 'test-project' });
  await assert.rejects(async () => {
    await client.searchOpenIssues();
  }, /No SONAR_TOKEN provided/);
});

test('SonarClient searchOpenIssues maps issues successfully', async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url, opts) => {
    assert.ok(url.includes('issues/search'));
    return {
      ok: true,
      json: async () => ({
        issues: [
          {
            key: 'AW-1',
            severity: 'MAJOR',
            type: 'BUG',
            message: 'Fix bug',
            component: 'src/foo.js',
            effort: '10min',
            rule: 'js:S1234'
          }
        ]
      })
    };
  };

  try {
    const client = new SonarClient({ SONAR_TOKEN: 'fake-token', SONAR_PROJECT: 'test-project' });
    const issues = await client.searchOpenIssues();
    assert.strictEqual(issues.length, 1);
    assert.strictEqual(issues[0].key, 'AW-1');
    assert.strictEqual(issues[0].severity, 'MAJOR');
    assert.strictEqual(issues[0].effort, '10min');
  } finally {
    global.fetch = originalFetch;
  }
});

test('SonarClient fetchApi handles HTTP error responses', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: false,
    status: 403,
    text: async () => 'Forbidden project access'
  });

  try {
    const client = new SonarClient({ SONAR_TOKEN: 'fake-token', SONAR_PROJECT: 'test-project' });
    await assert.rejects(async () => {
      await client.searchOpenIssues();
    }, /SonarQube API returned status 403/);
  } finally {
    global.fetch = originalFetch;
  }
});

test('SonarClient fetchApi handles timeout / AbortError', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => {
    const err = new Error('Aborted');
    err.name = 'AbortError';
    throw err;
  };

  try {
    const client = new SonarClient({ SONAR_TOKEN: 'fake-token', SONAR_PROJECT: 'test-project' });
    await assert.rejects(async () => {
      await client.searchOpenIssues();
    }, /SonarQube API request timeout/);
  } finally {
    global.fetch = originalFetch;
  }
});

test('SonarClient getQualityGateStatus returns OK status when successful', async () => {
  const originalFetch = global.fetch;
  global.fetch = async (url) => {
    assert.ok(url.includes('qualitygates/project_status'));
    assert.ok(url.includes('pullRequest=123'));
    return {
      ok: true,
      json: async () => ({
        projectStatus: {
          status: 'OK',
          conditions: []
        }
      })
    };
  };

  try {
    const client = new SonarClient({ SONAR_TOKEN: 'fake-token', SONAR_PROJECT: 'test-project' });
    const res = await client.getQualityGateStatus('test-project', '123');
    assert.strictEqual(res.status, 'OK');
    assert.deepStrictEqual(res.conditions, []);
  } finally {
    global.fetch = originalFetch;
  }
});

test('SonarClient getQualityGateStatus handles missing projectStatus or status', async () => {
  const originalFetch = global.fetch;
  global.fetch = async () => ({
    ok: true,
    json: async () => ({ projectStatus: {} })
  });

  try {
    const client = new SonarClient({ SONAR_TOKEN: 'fake-token', SONAR_PROJECT: 'test-project' });
    const res = await client.getQualityGateStatus();
    assert.strictEqual(res.status, 'ERROR');
    assert.ok(res.error.includes('no gate status'));
  } finally {
    global.fetch = originalFetch;
  }
});


// 2. Reporter reportFromLedger tests using temp dirs
test('Reporter reportFromLedger handles empty ledger', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);
  const reportPath = reporter.reportFromLedger();
  assert.ok(fs.existsSync(reportPath));
  const content = fs.readFileSync(reportPath, 'utf8');
  assert.ok(content.includes('no runs yet'));
});

test('Reporter reportFromLedger parses merged, refused/reverted, and needs-human from ledger', () => {
  const { runsDir } = sandbox();
  const reporter = new Reporter(runsDir);

  reporter.appendProofLedger({
    runId: 'run-alpha',
    mode: 'live',
    issueKey: 'ISSUE-1',
    action: 'merged',
    branch: 'fix/ISSUE-1',
    gateStatus: 'OK',
    message: 'Fixed issue 1'
  });

  reporter.appendProofLedger({
    runId: 'run-alpha',
    mode: 'live',
    issueKey: 'ISSUE-2',
    action: 'refused',
    branch: 'fix/ISSUE-2',
    gateStatus: 'ERROR',
    message: 'Gate failed'
  });

  reporter.appendProofLedger({
    runId: 'run-alpha',
    mode: 'live',
    issueKey: 'ISSUE-3',
    action: 'skipped',
    message: 'Requires human review'
  });

  const reportPath = reporter.reportFromLedger();
  assert.ok(fs.existsSync(reportPath));
  const content = fs.readFileSync(reportPath, 'utf8');
  assert.ok(content.includes('ISSUE-1'));
  assert.ok(content.includes('ISSUE-2'));
  assert.ok(content.includes('ISSUE-3'));
  assert.ok(content.includes('run-alpha'));
});

test('generateMorningReport output contains no raw newline inside a table cell when an issue message contains newlines, tabs and a pipe character, and that the pipe is escaped', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'tdnc-'));
  const runsDir = path.join(tmpDir, 'runs');
  const reporter = new Reporter(runsDir);
  const results = {
    fixed: [
      {
        key: 'ISSUE-99',
        message: 'Line 1\twith tab\nLine 2 with | pipe\nLine 3',
        branch: 'fix/ISSUE-99',
        gateStatus: 'OK'
      }
    ]
  };
  const reportPath = reporter.generateMorningReport(results);
  const report = fs.readFileSync(reportPath, 'utf8');
  const fixedDataLine = report.split('\n').find(l => l.includes('ISSUE-99'));
  assert.ok(fixedDataLine, 'Should find table row for ISSUE-99');
  assert.ok(!fixedDataLine.includes('\n'), 'Table row should not contain raw newlines');
  assert.ok(fixedDataLine.includes('\\|'), 'Pipe characters should be escaped');
});

