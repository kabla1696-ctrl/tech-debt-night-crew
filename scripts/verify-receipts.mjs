import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { verifyChain } from '../src/receipts.js';

function main() {
  const arg = process.argv[2] !== undefined ? process.argv[2] : 'runs/proof-ledger.jsonl';
  const allowed = {
    'runs/proof-ledger.jsonl': path.join(process.cwd(), 'runs', 'proof-ledger.jsonl'),
    'runs/gauntlet-ledger.jsonl': path.join(process.cwd(), 'runs', 'gauntlet-ledger.jsonl'),
  };

  if (!Object.prototype.hasOwnProperty.call(allowed, arg)) {
    console.error(`RECEIPTS: BROKEN at index 0: invalid ledger argument: ${arg}. Allowed ledgers: runs/proof-ledger.jsonl, runs/gauntlet-ledger.jsonl`);
    process.exit(1);
  }

  const ledgerPath = allowed[arg];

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
