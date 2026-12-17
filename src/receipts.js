import crypto from 'node:crypto';

export const GENESIS = 'GENESIS';

export function canonical(value) {
  if (value === null || typeof value !== 'object') {
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) {
    return '[' + value.map(canonical).join(',') + ']';
  }
  const keys = Object.keys(value).sort((a, b) => a.localeCompare(b));
  const sortedObj = {};
  for (const k of keys) {
    sortedObj[k] = value[k];
  }
  return JSON.stringify(sortedObj);
}

export function hashReceipt(entry) {
  const copy = { ...entry };
  delete copy.hash;
  const str = canonical(copy);
  return crypto.createHash('sha256').update(str).digest('hex');
}

export function chainEntry(prevEntry, entry) {
  const seq = prevEntry ? (prevEntry.seq ?? -1) + 1 : 0;
  const prevHash = prevEntry?.hash || GENESIS;
  const base = { ...entry, seq, prevHash };
  const hash = hashReceipt(base);
  return { ...base, hash };
}

export function verifyChain(entries) {
  if (!Array.isArray(entries)) {
    return { ok: false, checked: 0, legacy: 0, brokenAt: 0, reason: 'Entries must be an array' };
  }

  let checked = 0;
  let legacy = 0;
  let seenChained = false;
  let prevChainedHash = null;
  let expectedSeq = null;

  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i];
    if (!entry || typeof entry !== 'object') {
      return { ok: false, checked, legacy, brokenAt: i, reason: `Invalid entry at index ${i}` };
    }

    const hasHash = 'hash' in entry;

    if (!hasHash) {
      if (seenChained) {
        return { ok: false, checked, legacy, brokenAt: i, reason: `Legacy entry found after chained entry at index ${i}` };
      }
      legacy++;
      continue;
    }

    // Chained entry
    if (!seenChained) {
      seenChained = true;
      expectedSeq = entry.seq ?? 0;
    } else {
      if (entry.seq !== expectedSeq) {
        return { ok: false, checked, legacy, brokenAt: i, reason: `Sequence mismatch at index ${i}: expected ${expectedSeq}, got ${entry.seq}` };
      }
    }

    // Verify prevHash
    const expectedPrevHash = legacy > 0 && checked === 0 ? GENESIS : (prevChainedHash || GENESIS);
    if (entry.prevHash !== expectedPrevHash) {
      return { ok: false, checked, legacy, brokenAt: i, reason: `Previous hash mismatch at index ${i}: expected ${expectedPrevHash}, got ${entry.prevHash}` };
    }

    // Recompute hash
    const recomputed = hashReceipt(entry);
    if (recomputed !== entry.hash) {
      return { ok: false, checked, legacy, brokenAt: i, reason: `Hash mismatch at index ${i}: stored ${entry.hash}, recomputed ${recomputed}` };
    }

    prevChainedHash = entry.hash;
    expectedSeq = (entry.seq ?? 0) + 1;
    checked++;
  }

  return { ok: true, checked, legacy, brokenAt: null, reason: null };
}
