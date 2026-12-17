import process from 'node:process';
import fs from 'node:fs';
import { Crew } from './crew.js';

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'run';

  if (command === 'demo') {
    console.log('🚀 Running Tech-Debt Night Crew in OFFLINE DEMO mode...');
    const stateFile = 'state.json';
    try {
      if (fs.existsSync(stateFile)) fs.unlinkSync(stateFile);
    } catch (e) {}
    const fixtureIssues = [
      {
        key: 'ISSUE-001',
        severity: 'CRITICAL',
        type: 'CODE_SMELL',
        message: 'Unused variable unusedConfig in legacy.js',
        component: 'seed/legacy.js',
        effort: '10min'
      },
      {
        key: 'ISSUE-002',
        severity: 'MAJOR',
        type: 'BUG',
        message: 'Use === instead of == in legacy.js',
        component: 'seed/legacy.js',
        effort: '15min'
      },
      {
        key: 'ISSUE-003',
        severity: 'MAJOR',
        type: 'CODE_SMELL',
        message: 'Duplicated block in legacy.js',
        component: 'seed/legacy.js',
        effort: '20min',
        forceFail: true // Demonstrates gatekeeper FAIL and revert/refuse
      }
    ];

    const crew = new Crew({ simulated: true, fixtureIssues });
    const results = await crew.runCycle('demo-run');
    console.log('\n📊 DEMO COMPLETE!');
    console.log(`- Fixed: ${results.fixed.length}`);
    console.log(`- Skipped/Refused (Gate Fail simulated): ${results.skipped.length}`);
    console.log(`- Needs Human: ${results.needsHuman.length}`);
    console.log('Morning report generated at runs/morning-report.md');
    console.log('Proof ledger written to runs/proof-ledger.jsonl');
    process.exit(0);
  } else if (command === 'run') {
    console.log('🌙 Starting Tech-Debt Night Crew live run...');
    const crew = new Crew({ simulated: false });
    await crew.runCycle('live-run');
    process.exit(0);
  } else if (command === 'report') {
    console.log('📋 Generating morning report status...');
    const crew = new Crew({ simulated: true });
    crew.reporter.generateMorningReport({ fixed: [], skipped: [], needsHuman: [] });
    console.log('Morning report checked/generated.');
    process.exit(0);
  } else {
    console.error(`Unknown command: ${command}. Use run, demo, or report.`);
    process.exit(1);
  }
}

main().catch(err => {
  console.error('CLI execution error:', err);
  process.exit(1);
});
