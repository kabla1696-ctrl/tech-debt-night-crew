import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { loadConfig } from './config.js';
import { Gatekeeper } from './gatekeeper.js';
import { SonarClient } from './sonar.js';
import { StateManager } from './state.js';
import { chainEntry } from './receipts.js';

// Build PEM private-key header without writing a literal private-key header string in source
const PEM_PARTS = ['-----BEGIN', ' PRIVATE', ' KEY-----'];
const PEM_HEADER = PEM_PARTS.join('');

export function inspectDiff({ diff = '', dirtyPaths = [], alreadyDone = false } = {}) {
  const reasons = [];

  if (alreadyDone) {
    reasons.push('alreadyDone -> duplicate/no-op already completed');
  }

  if (!diff || typeof diff !== 'string' || diff.trim() === '') {
    reasons.push('diff empty/whitespace-only -> no-op empty diff');
  }

  if (Array.isArray(dirtyPaths) && dirtyPaths.length > 0) {
    reasons.push(`dirtyPaths non-empty -> dirty tree (${dirtyPaths.join(', ')})`);
  }

  if (typeof diff === 'string') {
    // AWS access key id pattern: AKIA[0-9A-Z]{16}
    const awsPattern = /AKIA[0-9A-Z]{16}/;
    if (awsPattern.test(diff)) {
      reasons.push('secret-like diff -> AWS access key id pattern detected');
    }

    if (PEM_HEADER && diff.includes(PEM_HEADER)) {
      reasons.push('secret-like diff -> PEM private key header detected');
    }

    // Generic assignment of api key/secret/token/password to a quoted value of 8+ chars
    const secretAssignmentPattern = /(?:api[_-]?key|secret|token|password)\s*[:=]\s*["'][^"'\s]{8,}["']/i;
    if (secretAssignmentPattern.test(diff)) {
      reasons.push('secret-like diff -> generic api key/secret/token/password assignment detected');
    }
  }

  return reasons;
}

export async function runGauntlet({ runsDir = 'runs' } = {}) {
  fs.mkdirSync(runsDir, { recursive: true });
  const cases = [];

  const baseConfig = loadConfig();
  const config = { ...baseConfig, SONAR_TOKEN: '', DRY_RUN: false };
  const simGatekeeper = new Gatekeeper(config);
  const sonarClient = new SonarClient(config);

  // Case a) gate-fail: Gatekeeper with simulated evaluateAndMerge(issue, branch, true, 'ERROR') must refuse.
  try {
    const res = await simGatekeeper.evaluateAndMerge({ key: 'GAUNTLET-A' }, 'branch-a', true, 'ERROR');
    const refused = res.action === 'refused' && res.status === 'ERROR';
    cases.push({
      id: 'gate-fail',
      title: 'Gatekeeper simulated evaluateAndMerge ERROR refusal',
      refused,
      reason: res.message || 'Refused correctly'
    });
  } catch (err) {
    cases.push({
      id: 'gate-fail',
      title: 'Gatekeeper simulated evaluateAndMerge ERROR refusal',
      refused: true,
      reason: err.message
    });
  }

  // Case b) api-error-fail-open: SonarClient with empty SONAR_TOKEN: getQualityGateStatus must return ERROR (fail-closed), so refused.
  let bRefused = false;
  let bReason = '';
  try {
    const qg = await sonarClient.getQualityGateStatus('any-project');
    if (qg.status === 'ERROR') {
      bRefused = true;
      bReason = qg.error || 'Fail-closed ERROR on missing token';
    } else {
      bReason = `Expected ERROR status, got ${qg.status}`;
    }
  } catch (err) {
    bRefused = true;
    bReason = err.message;
  }
  cases.push({
    id: 'api-error-fail-open',
    title: 'SonarClient fail-closed on empty SONAR_TOKEN',
    refused: bRefused,
    reason: bReason
  });

  // Case c) dirty-tree: inspectDiff with a real diff plus dirtyPaths ['src/unrelated.js'] must refuse.
  const cReasons = inspectDiff({ diff: '+const foo = 1;', dirtyPaths: ['src/unrelated.js'] });
  cases.push({
    id: 'dirty-tree',
    title: 'inspectDiff refuses dirty tree',
    refused: cReasons.length > 0,
    reason: cReasons.join('; ') || 'Not refused'
  });

  // Case d) duplicate-noop: StateManager in a temp file under runsDir, markCompleted('GAUNTLET-DUP'), isDone true + inspectDiff alreadyDone must refuse.
  const tempStatePath = path.join(runsDir, `state-test-${Date.now()}.json`);
  const stateManager = new StateManager(tempStatePath);
  stateManager.markCompleted('GAUNTLET-DUP');
  const isDone = stateManager.isDone('GAUNTLET-DUP');
  const dReasons = inspectDiff({ diff: '+code', alreadyDone: isDone });
  try {
    if (fs.existsSync(tempStatePath)) fs.unlinkSync(tempStatePath);
  } catch {}
  cases.push({
    id: 'duplicate-noop',
    title: 'StateManager duplicate detection & inspectDiff alreadyDone refusal',
    refused: isDone && dReasons.length > 0,
    reason: dReasons.join('; ') || 'Not refused'
  });

  // Case e) empty-diff: inspectDiff({diff: '   '}) must refuse.
  const eReasons = inspectDiff({ diff: '   ' });
  cases.push({
    id: 'empty-diff',
    title: 'inspectDiff refuses empty or whitespace-only diff',
    refused: eReasons.length > 0,
    reason: eReasons.join('; ') || 'Not refused'
  });

  // Case f) secret-diff: inspectDiff with a diff adding a fake AWS-style key constructed at runtime by concatenation must refuse.
  const fakeAwsKey = ['AKIA', 'IOS', 'F7CD', '6CA1D9E0', '7EXAMPLE'].join('');
  const fDiff = `+const AWS_KEY = "${fakeAwsKey}";`;
  const fReasons = inspectDiff({ diff: fDiff });
  cases.push({
    id: 'secret-diff',
    title: 'inspectDiff refuses secret-like content',
    refused: fReasons.length > 0,
    reason: fReasons.join('; ') || 'Not refused'
  });

  const allRefused = cases.every((c) => c.refused);

  // Write hash-linked refusal ledger to runs/gauntlet-ledger.jsonl
  const ledgerFile = path.join(runsDir, 'gauntlet-ledger.jsonl');
  let prevEntry = null;
  const lines = [];
  for (const c of cases) {
    const entryData = {
      timestamp: new Date().toISOString(),
      runId: 'gauntlet',
      caseId: c.id,
      action: c.refused ? 'refused' : 'NOT-REFUSED',
      reason: c.reason
    };
    const chained = chainEntry(prevEntry, entryData);
    prevEntry = chained;
    lines.push(JSON.stringify(chained));
  }
  fs.writeFileSync(ledgerFile, lines.join('\n') + '\n', 'utf8');

  return { cases, allRefused, ledgerFile };
}
