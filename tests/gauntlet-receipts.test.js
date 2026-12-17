import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { GENESIS, canonical, hashReceipt, chainEntry, verifyChain } from '../src/receipts.js';
import { inspectDiff, runGauntlet } from '../src/gauntlet.js';

test('receipts: canonical sorting and hashing', () => {
  const obj1 = { b: 2, a: 1 };
  const obj2 = { a: 1, b: 2 };
  assert.strictEqual(canonical(obj1), canonical(obj2));

  const h1 = hashReceipt({ a: 1, b: 2 });
  const h2 = hashReceipt({ b: 2, a: 1 });
  assert.strictEqual(h1, h2);
  assert.equal(typeof h1, 'string');
  assert.equal(h1.length, 64);
});

test('receipts: chainEntry and verifyChain chain of 3', () => {
  const e0 = chainEntry(null, { event: 'start' });
  const e1 = chainEntry(e0, { event: 'middle' });
  const e2 = chainEntry(e1, { event: 'end' });

  assert.strictEqual(e0.seq, 0);
  assert.strictEqual(e0.prevHash, GENESIS);
  assert.strictEqual(e1.seq, 1);
  assert.strictEqual(e1.prevHash, e0.hash);
  assert.strictEqual(e2.seq, 2);
  assert.strictEqual(e2.prevHash, e1.hash);

  const res = verifyChain([e0, e1, e2]);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.checked, 3);
  assert.strictEqual(res.legacy, 0);
  assert.strictEqual(res.brokenAt, null);
});

test('receipts: tampering middle entry breaks verify', () => {
  const e0 = chainEntry(null, { event: 'start' });
  const e1 = chainEntry(e0, { event: 'middle' });
  const e2 = chainEntry(e1, { event: 'end' });

  const tampered = { ...e1, event: 'tampered' };
  const res = verifyChain([e0, tampered, e2]);
  assert.strictEqual(res.ok, false);
  assert.equal(res.brokenAt, 1);
  assert.ok(res.reason.includes('Hash mismatch'));
});

test('receipts: legacy prefix then chained verifies ok', () => {
  const legacy1 = { event: 'old-1' };
  const legacy2 = { event: 'old-2' };
  const e0 = chainEntry({ seq: 1 }, { event: 'chained-1' });
  const e1 = chainEntry(e0, { event: 'chained-2' });

  const res = verifyChain([legacy1, legacy2, e0, e1]);
  assert.strictEqual(res.ok, true);
  assert.strictEqual(res.checked, 2);
  assert.strictEqual(res.legacy, 2);
});

test('receipts: legacy after chained breaks', () => {
  const e0 = chainEntry(null, { event: 'chained-1' });
  const legacyAfter = { event: 'legacy-after' };

  const res = verifyChain([e0, legacyAfter]);
  assert.strictEqual(res.ok, false);
  assert.equal(res.brokenAt, 1);
  assert.ok(res.reason.includes('Legacy entry found after chained entry'));
});

test('inspectDiff: clean diff returns []', () => {
  const reasons = inspectDiff({ diff: '+const a = 1;', dirtyPaths: [], alreadyDone: false });
  assert.deepStrictEqual(reasons, []);
});

test('inspectDiff: bad inputs refuse', () => {
  // empty diff
  assert.ok(inspectDiff({ diff: '' }).length > 0);
  // whitespace diff
  assert.ok(inspectDiff({ diff: '   \n ' }).length > 0);
  // dirty paths
  assert.ok(inspectDiff({ diff: '+code', dirtyPaths: ['file.js'] }).length > 0);
  // already done
  assert.ok(inspectDiff({ diff: '+code', alreadyDone: true }).length > 0);
  // aws key
  assert.ok(inspectDiff({ diff: '+const k = "AKIAIOSFODNN7EXAMPLE";' }).length > 0);
  // pem private key header
  assert.ok(inspectDiff({ diff: '+-----BEGIN PRIVATE KEY-----' }).length > 0);
  // generic secret assignment
  assert.ok(inspectDiff({ diff: '+const apiKey = "secret_token_12345";' }).length > 0);
});

test('runGauntlet in temp dir: allRefused true, 6 cases, ledger file verifyChain ok', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'gauntlet-test-'));
  try {
    const result = await runGauntlet({ runsDir: tmpDir });
    assert.strictEqual(result.allRefused, true);
    assert.strictEqual(result.cases.length, 6);
    assert.ok(fs.existsSync(result.ledgerFile));

    const lines = fs.readFileSync(result.ledgerFile, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map(l => JSON.parse(l));

    const verification = verifyChain(lines);
    assert.strictEqual(verification.ok, true);
    assert.strictEqual(verification.checked, 6);
  } finally {
    try {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    } catch {}
  }
});
