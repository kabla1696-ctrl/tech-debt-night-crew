import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { spawnSync } from 'node:child_process';

const cliPath = path.resolve('src/cli.js');

test('cli run --dry-run: runs simulated cycle, exit 0, contains DRY-RUN and Fixed: 2', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-dry-run-'));
  try {
    const runsDir = path.join(tmpDir, 'runs');
    const stateFile = path.join(tmpDir, 'state.json');

    const res = spawnSync(process.execPath, [cliPath, 'run', '--dry-run'], {
      env: { ...process.env, RUNS_DIR: runsDir, STATE_FILE: stateFile },
      encoding: 'utf8'
    });

    assert.strictEqual(res.status, 0, `Expected exit 0, got ${res.status}. stderr: ${res.stderr}`);
    const output = res.stdout + '\n' + res.stderr;
    assert.ok(output.includes('DRY-RUN'), `Expected output to contain DRY-RUN. Got: ${output}`);
    assert.ok(output.includes('Fixed: 2'), `Expected output to contain Fixed: 2. Got: ${output}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('cli run with unknown/bogus flag: non-zero exit and no live-cycle line', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-dry-run-'));
  try {
    const runsDir = path.join(tmpDir, 'runs');
    const stateFile = path.join(tmpDir, 'state.json');

    const res = spawnSync(process.execPath, [cliPath, 'run', '--bogus'], {
      env: { ...process.env, RUNS_DIR: runsDir, STATE_FILE: stateFile },
      encoding: 'utf8'
    });

    assert.notStrictEqual(res.status, 0, `Expected non-zero exit for bogus flag, got ${res.status}`);
    const output = res.stdout + '\n' + res.stderr;
    assert.strictEqual(output.includes('Starting Tech-Debt Night Crew live cycle...'), false, 'Should never start live cycle on unknown flag');
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});

test('cli run --loop --dry-run: non-zero exit', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'cli-dry-run-'));
  try {
    const runsDir = path.join(tmpDir, 'runs');
    const stateFile = path.join(tmpDir, 'state.json');

    const res = spawnSync(process.execPath, [cliPath, 'run', '--loop', '--dry-run'], {
      env: { ...process.env, RUNS_DIR: runsDir, STATE_FILE: stateFile },
      encoding: 'utf8'
    });

    assert.notStrictEqual(res.status, 0, `Expected non-zero exit for --loop --dry-run, got ${res.status}`);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
