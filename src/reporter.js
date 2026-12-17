import fs from 'node:fs';
import path from 'node:path';

/**
 * Reporter module: runs/<date>.log timestamped lines + morning-report.md fixed/skipped/needs-human
 * + runs/proof-ledger.jsonl append-only ledger entries.
 */
export class Reporter {
  constructor(runsDir = 'runs') {
    this.runsDir = runsDir;
    if (!fs.existsSync(this.runsDir)) {
      fs.mkdirSync(this.runsDir, { recursive: true });
    }
  }

  getTimestamp() {
    return new Date().toISOString();
  }

  logRunEvent(runId, message) {
    const logFile = path.join(this.runsDir, `${runId}.log`);
    const line = `[${this.getTimestamp()}] ${message}\n`;
    fs.appendFileSync(logFile, line, 'utf8');
  }

  appendProofLedger(entry) {
    const ledgerFile = path.join(this.runsDir, 'proof-ledger.jsonl');
    const record = {
      timestamp: this.getTimestamp(),
      ...entry
    };
    fs.appendFileSync(ledgerFile, JSON.stringify(record) + '\n', 'utf8');
  }

  generateMorningReport(results) {
    const activeResults = results || { fixed: [], skipped: [], needsHuman: [] };
    const reportPath = path.join(this.runsDir, 'morning-report.md');
    const dateStr = new Date().toISOString().split('T')[0];

    const fixedList = activeResults.fixed.length > 0
      ? activeResults.fixed.map(f => `- **${f.key}** (${f.message || 'Fixed'}) [Branch: \`${f.branch}\`, Gate: **${f.gateStatus || 'OK'}**]`).join('\n')
      : '_No issues fixed in this run._';

    const skippedList = activeResults.skipped.length > 0
      ? activeResults.skipped.map(s => `- **${s.key}** (${s.reason || 'Skipped'})`).join('\n')
      : '_No issues skipped._';

    const needsHumanList = activeResults.needsHuman.length > 0
      ? activeResults.needsHuman.map(n => `- **${n.key}** (${n.reason || 'Requires human review'})`).join('\n')
      : '_None._';

    const content = `# Tech-Debt Night Crew - Morning Report (${dateStr})

## Executive Summary
Autonomous tech-debt remediation run completed with SonarQube quality gate enforcement.

### Fixed (${results.fixed.length})
${fixedList}

### Skipped (${results.skipped.length})
${skippedList}

### Needs Human Review (${results.needsHuman.length})
${needsHumanList}

---
*Proof ledger entries recorded in \`runs/proof-ledger.jsonl\`. SonarCloud Project: [kabla1696-ctrl_tech-debt-night-crew](https://sonarcloud.io/project/overview?id=kabla1696-ctrl_tech-debt-night-crew).*
`;

    fs.writeFileSync(reportPath, content, 'utf8');
    return reportPath;
  }
}
