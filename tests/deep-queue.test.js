import test from 'node:test';
import assert from 'node:assert';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { QUEUE, buildManifest, moduleSource, writeQueue } from '../scripts/seed-deep-queue.mjs';

test('QUEUE has 18 entries, unique ids, 6 distinct files, 3 per file', () => {
  assert.strictEqual(QUEUE.length, 18);

  const ids = QUEUE.map(e => e.id);
  const uniqueIds = new Set(ids);
  assert.strictEqual(uniqueIds.size, 18);

  const files = QUEUE.map(e => e.file);
  const uniqueFiles = [...new Set(files)];
  assert.strictEqual(uniqueFiles.length, 6);
  assert.deepStrictEqual(uniqueFiles.sort(), [
    'billing.js',
    'inventory.js',
    'notifications.js',
    'pricing.js',
    'reports.js',
    'sessions.js'
  ].sort());

  for (const file of uniqueFiles) {
    const entriesForFile = QUEUE.filter(e => e.file === file);
    assert.strictEqual(entriesForFile.length, 3, `File ${file} should have exactly 3 entries`);
  }
});

test('buildManifest() twice is deep-equal and totalIssues is 18', () => {
  const m1 = buildManifest();
  const m2 = buildManifest();
  assert.deepStrictEqual(m1, m2);
  assert.strictEqual(m1.totalIssues, 18);
});

test('moduleSource for each file is non-empty and contains export', () => {
  const files = ['billing.js', 'inventory.js', 'notifications.js', 'reports.js', 'sessions.js', 'pricing.js'];
  for (const file of files) {
    const src = moduleSource(file);
    assert.strictEqual(typeof src, 'string');
    assert.ok(src.length > 0);
    assert.ok(src.includes('export'));
  }
});

test('writeQueue creates 6 js files plus manifest.json, second call without force throws, with force succeeds', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'deep-queue-test-'));
  try {
    const written = writeQueue(tmpDir);
    assert.strictEqual(written.length, 7); // 6 modules + manifest.json

    const manifestPath = path.join(tmpDir, 'manifest.json');
    assert.ok(fs.existsSync(manifestPath));

    const files = ['billing.js', 'inventory.js', 'notifications.js', 'reports.js', 'sessions.js', 'pricing.js'];
    for (const f of files) {
      assert.ok(fs.existsSync(path.join(tmpDir, f)));
    }

    // Second write without force should throw
    assert.throws(() => {
      writeQueue(tmpDir, false);
    }, /--force/);

    // Second write with force should succeed
    const writtenForce = writeQueue(tmpDir, true);
    assert.strictEqual(writtenForce.length, 7);
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
});
