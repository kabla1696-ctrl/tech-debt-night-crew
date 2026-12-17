import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { verifyChain } from '../src/receipts.js';

function main() {
  const arg = process.argv[2] || 'runs/proof-ledger.jsonl';
  const resolvedPath = path.resolve(process.cwd(), arg);
  const relative = path.relative(process.cwd(), resolvedPath);
  if (relative.startsWith('..') || path.isAbsolute(relative)) {
    console.error(`RECEIPTS: BROKEN at index 0: path traversal detected: ${arg}`);
    process.exit(1);
  }
  const ledgerPath = resolvedPath;

  if (!fs.existsSync(ledgerPath)) {
    console.error(`RECEIPTS: BROKEN at index 0: ledger file not found at ${ledgerPath}`);
    process.exit(1);
  }

  let lines = [];
  try {
    lines = fs.readFileSync(ledgerPath, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => JSON.parse(line));
  } catch (err) {
    console.error(`RECEIPTS: BROKEN at index 0: failed to parse JSONL: ${err.message}`);
    process.exit(1);
  }

  const result = verifyChain(lines);

  if (result.ok) {
    console.log(`RECEIPTS: OK (${result.checked} chained, ${result.legacy} legacy)`);
    process.exit(0);
  } else {
    console.log(`RECEIPTS: BROKEN at index ${result.brokenAt}: ${result.reason}`);
    process.exit(1);
  }
}

main();
