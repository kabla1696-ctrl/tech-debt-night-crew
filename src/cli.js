import process from 'node:process';
import fs from 'node:fs';
import path from 'node:path';
import { Crew } from './crew.js';
import { loadConfig } from './config.js';

const FIXTURE_ISSUES = [
  {
    key: 'ISSUE-001', severity: 'CRITICAL', type: 'CODE_SMELL',
    message: 'Unused variable unusedConfig in legacy.js',
    component: 'seed/legacy.js', effort: '10min'
  },
  {
    key: 'ISSUE-002', severity: 'MAJOR', type: 'BUG',
    message: 'Use === instead of == in legacy.js',
    component: 'seed/legacy.js', effort: '15min'
  },
  {
    key: 'ISSUE-003', severity: 'MAJOR', type: 'CODE_SMELL',
    message: 'Duplicated block in legacy.js',
    component: 'seed/legacy.js', effort: '20min',
    forceFail: true // Demonstrates the gatekeeper refusing a merge
  }
];

async function runSimulatedCycle(runIdLabel = 'demo-run', modeLabel = 'DEMO') {
  const config = loadConfig();
  console.log(`Running Tech-Debt Night Crew in OFFLINE ${modeLabel} mode (simulated gate, no git touched)...`);
  const explicitState = Boolean(process.env.STATE_FILE);
  const stateFile = explicitState ? config.STATE_FILE : path.join(config.RUNS_DIR, '.demo-state.json');
  if (!explicitState) {
    fs.mkdirSync(config.RUNS_DIR, { recursive: true });
    fs.rmSync(stateFile, { force: true });
  }
  const crew = new Crew({ simulated: true, fixtureIssues: FIXTURE_ISSUES, stateFile });
  const results = await crew.runCycle(runIdLabel);
  console.log(`\n${modeLabel} COMPLETE!`);
  console.log(`- Fixed: ${results.fixed.length}`);
  console.log(`- Refused (gate said no, nothing merged): ${results.skipped.length}`);
  console.log(`- Needs Human: ${results.needsHuman.length}`);
  console.log(`Morning report: ${path.join(config.RUNS_DIR, 'morning-report.md')}`);
  console.log(`Proof ledger: ${path.join(config.RUNS_DIR, 'proof-ledger.jsonl')}`);
  return results;
}

async function main() {
  const args = process.argv.slice(2);
  const command = args[0] || 'run';
  const config = loadConfig();

  if (command === 'demo') {
    await runSimulatedCycle('demo-run', 'DEMO');
    return;
  }

  if (command === 'run') {
    const hasLoop = args.includes('--loop');
    const hasDryRun = args.includes('--dry-run');
    const unknownArgs = args.slice(1).filter(arg => arg !== '--loop' && arg !== '--dry-run');

    if (unknownArgs.length > 0) {
      console.error(`Unknown run flag(s): ${unknownArgs.join(', ')}. Use run [--loop|--dry-run].`);
      process.exitCode = 1;
      return;
    }

    if (hasLoop && hasDryRun) {
      console.error('Error: --loop and --dry-run cannot be used together. run --dry-run is a single simulated cycle; npm run dry-run is loop readiness.');
      process.exitCode = 1;
      return;
    }

    if (hasDryRun) {
      await runSimulatedCycle('dry-run', 'DRY-RUN');
      return;
    }

    const crew = new Crew({ simulated: false });
    process.on('SIGTERM', () => crew.requestStop());
    process.on('SIGINT', () => crew.requestStop());
    if (hasLoop) {
      console.log(`Starting unattended loop: up to ${config.MAX_RUNTIME_MINUTES}min, poll every ${config.POLL_MINUTES}min. Ctrl+C checkpoints and stops.`);
      await crew.runLoop('night-crew-loop');
    } else {
      console.log('Starting Tech-Debt Night Crew live cycle...');
      await crew.runCycle('live-run');
    }
    return;
  }

  if (command === 'report') {
    const crew = new Crew({ simulated: true });
    const reportPath = crew.reporter.reportFromLedger();
    console.log(`Morning report rebuilt from proof ledger: ${reportPath}`);
    return;
  }

  console.error(`Unknown command: ${command}. Use run [--loop|--dry-run], demo, or report.`);
  process.exitCode = 1;
}

main().catch((err) => {
  console.error('CLI execution error:', err);
  process.exitCode = 1;
});
