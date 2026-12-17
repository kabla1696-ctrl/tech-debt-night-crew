import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import process from 'node:process';
import { execFileSync } from 'node:child_process';
import { verifyChain } from '../src/receipts.js';

function getShortCommit() {
  try {
    return execFileSync('/usr/bin/git', ['rev-parse', '--short', 'HEAD'], { encoding: 'utf8' }).trim();
  } catch {
    return null;
  }
}

function runStep(id, fn) {
  const start = Date.now();
  try {
    const detail = fn();
    const durationMs = Date.now() - start;
    console.log(`PASS  ${id} (${durationMs}ms)`);
    return { id, ok: true, detail, durationMs };
  } catch (err) {
    const durationMs = Date.now() - start;
    const detail = err.message || String(err);
    console.log(`FAIL  ${id} (${durationMs}ms): ${detail}`);
    return { id, ok: false, detail, durationMs };
  }
}

function main() {
  console.log('=== JUDGE REPLAY RUNBOOK ===');
  console.log(`Started at: ${new Date().toISOString()}`);

  const steps = [];

  // Step 1: tests
  steps.push(runStep('tests', () => {
    const output = execFileSync(process.execPath, ['--test'], {
      maxBuffer: 20 * 1024 * 1024,
      timeout: 180 * 1000,
      encoding: 'utf8'
    });
    // Parse TAP pass/fail, ok exit0+fail0
    const passMatches = output.match(/^# pass\s+(\d+)/m);
    const failMatches = output.match(/^# fail\s+(\d+)/m);
    const passed = passMatches ? Number.parseInt(passMatches[1], 10) : null;
    const failed = failMatches ? Number.parseInt(failMatches[1], 10) : null;

    if (failed !== 0 || passed === null || passed === 0) {
      throw new Error(`TAP test failure or unexpected output. Passed: ${passed}, Failed: ${failed}`);
    }
    return `TAP passed: ${passed}, failed: ${failed}`;
  }));

  // Step 2: coverage
  steps.push(runStep('coverage', () => {
    const output = execFileSync(process.execPath, ['--experimental-test-coverage', '--test'], {
      maxBuffer: 20 * 1024 * 1024,
      timeout: 180 * 1000,
      encoding: 'utf8'
    });
    // Parse all-files line percent, ok >=90
    // Node test coverage output typically has a summary table like:
    // all files |   95.12 | ...
    const lines = output.split('\n');
    let linePct = null;
    for (const line of lines) {
      if (line.includes('all files')) {
        const parts = line.split('|').map(p => p.trim());
        if (parts.length >= 2) {
          const val = Number.parseFloat(parts[1]);
          if (!Number.isNaN(val)) {
            linePct = val;
            break;
          }
        }
      }
    }

    if (linePct === null) {
      // Fallback search for any line matching coverage percentage if format differs
      const match = output.match(/all files\s+\|\s+([\d.]+)/);
      if (match) {
        linePct = Number.parseFloat(match[1]);
      }
    }

    if (linePct === null || Number.isNaN(linePct)) {
      throw new Error('Could not parse all files line coverage percentage from test coverage output.');
    }

    if (linePct < 90) {
      throw new Error(`Line coverage ${linePct}% is below required 90% threshold.`);
    }

    return `All files line coverage: ${linePct}% (>= 90%)`;
  }));

  // Step 3: demo
  steps.push(runStep('demo', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-judge-demo-'));
    const runsDir = path.join(tempDir, 'runs');
    const stateFile = path.join(tempDir, 'state.json');

    const env = {
      ...process.env,
      RUNS_DIR: runsDir,
      STATE_FILE: stateFile,
      STEP_DELAY_MS: '0'
    };

    const output = execFileSync(process.execPath, ['src/cli.js', 'demo'], {
      env,
      maxBuffer: 20 * 1024 * 1024,
      timeout: 180 * 1000,
      encoding: 'utf8'
    });

    const hasFixed2 = /Fixed:\s*2/.test(output);
    const hasRefused1 = /Refused[^:]*:\s*1/.test(output) || /Refused:\s*1/.test(output);

    if (!hasFixed2 || !hasRefused1) {
      throw new Error(`Demo output missing expected metrics. Output:\n${output}`);
    }

    return 'Demo completed successfully with Fixed: 2 and Refused: 1';
  }));

  // Step 4: gauntlet
  steps.push(runStep('gauntlet', () => {
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-judge-gauntlet-'));
    const runsDir = path.join(tempDir, 'runs');

    const env = {
      ...process.env,
      GAUNTLET_RUNS_DIR: runsDir
    };

    const output = execFileSync(process.execPath, ['scripts/gauntlet.mjs'], {
      env,
      maxBuffer: 20 * 1024 * 1024,
      timeout: 180 * 1000,
      encoding: 'utf8'
    });

    if (!output.includes('GAUNTLET: PASS')) {
      throw new Error(`Gauntlet did not pass. Output:\n${output}`);
    }

    return 'GAUNTLET: PASS (6/6 bad fixes refused)';
  }));

  // Step 5: receipts
  steps.push(runStep('receipts', () => {
    const proofLedgerPath = path.join(process.cwd(), 'runs', 'proof-ledger.jsonl');
    const gauntletLedgerPath = path.join(process.cwd(), 'runs', 'gauntlet-ledger.jsonl');

    if (!fs.existsSync(proofLedgerPath) || !fs.existsSync(gauntletLedgerPath)) {
      throw new Error('Ledger files not found under runs/');
    }

    const proofLines = fs.readFileSync(proofLedgerPath, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
    const gauntletLines = fs.readFileSync(gauntletLedgerPath, 'utf8').split('\n').filter(Boolean).map(JSON.parse);

    const proofRes = verifyChain(proofLines);
    if (!proofRes.ok) {
      throw new Error(`Proof ledger verification failed at index ${proofRes.brokenAt}: ${proofRes.reason}`);
    }

    const gauntletRes = verifyChain(gauntletLines);
    if (!gauntletRes.ok) {
      throw new Error(`Gauntlet ledger verification failed at index ${gauntletRes.brokenAt}: ${gauntletRes.reason}`);
    }

    // Fresh temp gauntlet ledger test
    const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), 'night-crew-judge-receipts-'));
    const tempRunsDir = path.join(tempDir, 'runs');
    const env = {
      ...process.env,
      GAUNTLET_RUNS_DIR: tempRunsDir
    };
    execFileSync(process.execPath, ['scripts/gauntlet.mjs'], {
      env,
      maxBuffer: 20 * 1024 * 1024,
      timeout: 180 * 1000,
      encoding: 'utf8'
    });
    const tempLedgerPath = path.join(tempRunsDir, 'gauntlet-ledger.jsonl');
    const tempLines = fs.readFileSync(tempLedgerPath, 'utf8').split('\n').filter(Boolean).map(JSON.parse);
    const tempRes = verifyChain(tempLines);
    if (!tempRes.ok) {
      throw new Error(`Fresh temp gauntlet ledger verification failed at index ${tempRes.brokenAt}: ${tempRes.reason}`);
    }

    return `Verified proof ledger (${proofRes.checked} chained, ${proofRes.legacy} legacy) and gauntlet ledgers (${gauntletRes.checked} chained, temp ${tempRes.checked} chained).`;
  }));

  // Step 6: pull-the-plug
  steps.push(runStep('pull-the-plug', () => {
    const output = execFileSync('/bin/bash', ['scripts/pull-the-plug.sh'], {
      maxBuffer: 20 * 1024 * 1024,
      timeout: 180 * 1000,
      encoding: 'utf8'
    });

    if (!output.includes('PULL-THE-PLUG PROOF: PASS')) {
      throw new Error(`Pull-the-plug proof did not pass. Output:\n${output}`);
    }

    return 'PULL-THE-PLUG PROOF: PASS';
  }));

  // Step 7: dry-run
  steps.push(runStep('dry-run', () => {
    const output = execFileSync(process.execPath, ['scripts/dry-run-readiness.mjs'], {
      maxBuffer: 20 * 1024 * 1024,
      timeout: 180 * 1000,
      encoding: 'utf8'
    });

    if (!output.includes('DRY-RUN READINESS: PASS')) {
      throw new Error(`Dry-run readiness proof did not pass. Output:\n${output}`);
    }

    return 'DRY-RUN READINESS: PASS';
  }));

  const passedCount = steps.filter(s => s.ok).length;
  const totalCount = steps.length;
  const verdict = passedCount === totalCount ? 'PASS' : 'FAIL';

  // Comment honestly: pull-the-plug/dry-run refresh proof logs under runs/, demo/gauntlet temp-isolated, no token/network/quota, does not claim 6h run.
  const verdictObj = {
    generatedAt: new Date().toISOString(),
    commit: getShortCommit(),
    verdict,
    comment: 'pull-the-plug and dry-run refresh proof logs under runs/; demo and gauntlet run in temp isolation; runs offline without tokens/network/quotas; does not claim the 6h unattended night run.',
    steps,
    summary: {
      passed: passedCount,
      total: totalCount
    }
  };

  fs.mkdirSync('runs', { recursive: true });
  const verdictPath = 'runs/judge-replay-verdict.json';
  fs.writeFileSync(verdictPath, JSON.stringify(verdictObj, null, 2) + '\n', 'utf8');

  // Print PASS/FAIL lines per step, verdict path, JUDGE REPLAY: PASS/FAIL.
  console.log('');
  console.log(`Verdict written to: ${verdictPath}`);
  console.log(`JUDGE REPLAY: ${verdict}`);

  if (verdict !== 'PASS') {
    process.exit(1);
  }
}

main();
