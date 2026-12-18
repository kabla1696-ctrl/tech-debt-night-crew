import fs from 'node:fs';
import path from 'node:path';
import { chainEntry } from './receipts.js';

function clean(text) {
  const str = String(text ?? '');
  const escaped = str.replace(/\|/g, '\\|');
  return escaped
    .split(/\r?\n/)
    .map(line => line.replace(/[ \t]+/g, ' ').trim())
    .filter(Boolean)
    .join(' ');
}

/**
 * Reporter: timestamped run log, hash-linked append-only proof ledger (one JSON line per
 * gate decision, with run id + mode so demo and live entries can never be
 * confused), and the morning report a human reads with coffee.
 * The refused list is a feature: every fix the gate said no to is named,
 * with the reason. Nothing is quietly dropped.
 */
export class Reporter {
  constructor(runsDir = 'runs') {
    this.runsDir = runsDir;
    fs.mkdirSync(this.runsDir, { recursive: true });
  }

  getTimestamp() {
    return new Date().toISOString();
  }

  logRunEvent(runId, message) {
    const logFile = path.join(this.runsDir, `${runId}.log`);
    fs.appendFileSync(logFile, `[${this.getTimestamp()}] ${message}\n`, 'utf8');
  }

  appendProofLedger(entry) {
    const ledgerFile = path.join(this.runsDir, 'proof-ledger.jsonl');
    const existing = this.readLedger();
    const last = existing.length > 0 ? existing[existing.length - 1] : null;
    let prevEntry = last;
    if (prevEntry && prevEntry.seq === undefined) {
      prevEntry = { ...prevEntry, seq: existing.length - 1 };
    }
    const record = chainEntry(prevEntry, { timestamp: this.getTimestamp(), ...entry });
    fs.appendFileSync(ledgerFile, JSON.stringify(record) + '\n', 'utf8');
    return record;
  }

  readLedger() {
    const ledgerFile = path.join(this.runsDir, 'proof-ledger.jsonl');
    if (!fs.existsSync(ledgerFile)) return [];
    return fs.readFileSync(ledgerFile, 'utf8')
      .split('\n')
      .filter(Boolean)
      .map((line) => {
        try { return JSON.parse(line); } catch { return null; }
      })
      .filter(Boolean);
  }

  generateMorningReport(results, meta = {}) {
    const safe = results || {};
    const fixed = safe.fixed || [];
    const refused = safe.skipped || safe.refused || [];
    const needsHuman = safe.needsHuman || [];
    const dateStr = new Date().toISOString().split('T')[0];
    const mode = meta.mode || 'live';
    const verdict = refused.length === 0 && needsHuman.length === 0
      ? 'Clean night: everything the crew touched passed the gate.'
      : 'Honest night: the gate refused some work and it was NOT merged. Details below.';

    const fixedRows = fixed.length
      ? fixed.map((f) => `| ${clean(f.key)} | ${clean(f.message || 'Fixed')} | \`${clean(f.branch)}\` | **${clean(f.gateStatus || 'OK')}** |`).join('\n')
      : '| - | _Nothing merged this run._ | - | - |';

    const refusedList = refused.length
      ? refused.map((s) => `- **${clean(s.key)}** — ${clean(s.reason || 'Refused by gate')}`).join('\n')
      : '_Nothing refused. The gate said yes to everything, or the queue was empty._';

    const needsHumanList = needsHuman.length
      ? needsHuman.map((n) => `- **${clean(n.key)}** — ${clean(n.reason || 'Requires human review')}`).join('\n')
      : '_None. No human needed._';

    const content = `# Tech-Debt Night Crew — Morning Report (${dateStr})

${verdict}

| Fixed & merged | Refused by gate | Needs human | Mode |
|---|---|---|---|
| ${fixed.length} | ${refused.length} | ${needsHuman.length} | ${clean(mode)} |

${meta.runId ? `Run: \`${clean(meta.runId)}\`${meta.startedAt ? ` · started ${clean(meta.startedAt)}` : ''}${meta.finishedAt ? ` · finished ${clean(meta.finishedAt)}` : ''}\n` : ''}
## Fixed and merged (${fixed.length})

| Issue | What | Branch | Sonar gate |
|---|---|---|---|
${fixedRows}

## Refused — gate said no, nothing merged (${refused.length})

${refusedList}

## Needs a human (${needsHuman.length})

${needsHumanList}

## Proof

- Every decision above is one append-only line in \`runs/proof-ledger.jsonl\` (run id, mode, branch, gate status, timestamp).
- SonarQube Cloud: [kabla1696-ctrl_tech-debt-night-crew](https://sonarcloud.io/project/overview?id=kabla1696-ctrl_tech-debt-night-crew)
- Rule that never bends: no explicit gate **OK**, no merge. Errors, timeouts and missing tokens refuse too.

## What happens next

Refused branches are kept for inspection, not deleted. Needs-human items stay
in the queue for the next night unless a human closes them.
`;

    const reportPath = path.join(this.runsDir, 'morning-report.md');
    fs.writeFileSync(reportPath, content, 'utf8');
    return reportPath;
  }

  /** Rebuild the morning report from the most recent run in the ledger. */
  reportFromLedger() {
    const entries = this.readLedger();
    if (entries.length === 0) {
      return this.generateMorningReport({ fixed: [], skipped: [], needsHuman: [] }, { mode: 'no runs yet' });
    }
    const lastRunId = entries[entries.length - 1].runId;
    const mine = lastRunId ? entries.filter((e) => e.runId === lastRunId) : entries;
    const results = { fixed: [], skipped: [], needsHuman: [] };
    for (const e of mine) {
      if (e.action === 'merged') {
        results.fixed.push({ key: e.issueKey, branch: e.branch, gateStatus: e.gateStatus, message: e.message });
      } else if (e.action === 'refused' || e.action === 'reverted') {
        results.skipped.push({ key: e.issueKey, reason: e.message || `Gate ${e.gateStatus}` });
      } else {
        results.needsHuman.push({ key: e.issueKey, reason: e.message || e.action });
      }
    }
    return this.generateMorningReport(results, {
      runId: lastRunId || 'ledger',
      mode: mine[0]?.mode || 'live'
    });
  }
}
