import test from 'node:test';
import assert from 'node:assert';
import { calculateTotal, processUserData } from '../seed/legacy.js';

test('calculateTotal sums active items correctly', () => {
  const items = [
    { status: 'active', price: 10 },
    { status: 'inactive', price: 20 },
    { status: 'active', price: 30 }
  ];
  assert.strictEqual(calculateTotal(items), 40);
});

test('processUserData handles gold tier', () => {
  const res = processUserData({ name: 'Alice', tier: 'gold' });
  assert.deepStrictEqual(res, { score: 100, bonus: 100, name: 'Alice' });
});

test('processUserData handles silver tier', () => {
  const res = processUserData({ name: 'Bob', tier: 'silver' });
  assert.deepStrictEqual(res, { score: 50, bonus: 50, name: 'Bob' });
});

test('processUserData handles other tier', () => {
  const res = processUserData({ name: 'Charlie', tier: 'bronze' });
  assert.deepStrictEqual(res, { score: 10, bonus: 10, name: 'Charlie' });
});

test('processUserData handles null/undefined user', () => {
  assert.strictEqual(processUserData(null), null);
  assert.strictEqual(processUserData(undefined), null);
});
