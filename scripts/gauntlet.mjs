import process from 'node:process';
import { runGauntlet } from '../src/gauntlet.js';

async function main() {
  const runsDir = process.env.GAUNTLET_RUNS_DIR || 'runs';
  const result = await runGauntlet({ runsDir });

  for (const c of result.cases) {
    const statusStr = c.refused ? 'REFUSED' : 'NOT-REFUSED';
    console.log(`${statusStr} ${c.id} - ${c.reason}`);
  }

  console.log(`Ledger: ${result.ledgerFile}`);

  if (result.allRefused && result.cases.length === 6) {
    console.log('GAUNTLET: PASS (6/6 planted bad fixes refused)');
    process.exit(0);
  } else {
    console.log(`GAUNTLET: FAIL (${result.cases.filter(c => c.refused).length}/6 planted bad fixes refused)`);
    process.exit(1);
  }
}

main().catch((err) => {
  console.error('GAUNTLET ERROR:', err);
  process.exit(1);
});
