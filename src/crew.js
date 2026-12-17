import { loadConfig } from './config.js';
import { SonarClient } from './sonar.js';
import { Scout } from './scout.js';
import { Fixer } from './fixer.js';
import { Gatekeeper } from './gatekeeper.js';
import { Reporter } from './reporter.js';
import { StateManager } from './state.js';

/**
 * Crew orchestrator: coordinates Scout -> Fixer -> Gatekeeper -> Reporter cycles.
 */
export class Crew {
  constructor(options = {}) {
    this.config = loadConfig();
    this.sonar = new SonarClient(this.config);
    this.scout = new Scout();
    this.fixer = new Fixer(this.config);
    this.gatekeeper = new Gatekeeper(this.config);
    this.reporter = new Reporter();
    this.state = new StateManager();
    this.simulated = options.simulated || false;
    this.fixtureIssues = options.fixtureIssues || null;
  }

  async runCycle(runId = 'night-crew-run') {
    this.reporter.logRunEvent(runId, 'Starting Tech-Debt Night Crew cycle');

    let issues = [];
    if (this.simulated && this.fixtureIssues) {
      issues = this.fixtureIssues;
    } else {
      try {
        issues = await this.sonar.searchOpenIssues();
      } catch (err) {
        this.reporter.logRunEvent(runId, `Failed to fetch SonarQube issues: ${err.message}`);
        return { fixed: [], skipped: [], needsHuman: [] };
      }
    }

    const rankedQueue = this.scout.rankIssues(issues);
    this.reporter.logRunEvent(runId, `Scout ranked ${rankedQueue.length} issues`);

    const maxFixes = this.config.MAX_FIXES || 5;
    let fixedCount = 0;

    const results = {
      fixed: [],
      skipped: [],
      needsHuman: []
    };

    for (const issue of rankedQueue) {
      if (fixedCount >= maxFixes) {
        this.reporter.logRunEvent(runId, `Reached max fixes limit (${maxFixes}). Stopping queue.`);
        results.skipped.push({ key: issue.key, reason: 'Max fixes limit reached' });
        this.state.markSkipped(issue.key, 'Max fixes limit reached');
        continue;
      }

      if (this.state.isDone(issue.key)) {
        this.reporter.logRunEvent(runId, `Skipping already processed issue ${issue.key} (state resume check)`);
        continue;
      }

      this.state.setInProgress(issue.key);
      this.reporter.logRunEvent(runId, `Processing issue ${issue.key} [severity: ${issue.severity}, score: ${issue.score?.toFixed(2)}]`);

      // 1. Fixer
      const fixResult = await this.fixer.fixIssue(issue, this.simulated);
      if (!fixResult.success) {
        this.reporter.logRunEvent(runId, `Fixer failed for ${issue.key}: ${fixResult.error}`);
        results.needsHuman.push({ key: issue.key, reason: fixResult.error || 'Fixer failed' });
        this.state.markSkipped(issue.key, 'Fixer failed');
        this.reporter.appendProofLedger({
          issueKey: issue.key,
          branch: fixResult.branch,
          gateStatus: 'ERROR',
          action: 'fixer_failed',
          message: fixResult.error
        });
        continue;
      }

      // 2. Gatekeeper
      const gateResult = await this.gatekeeper.evaluateAndMerge(issue, fixResult.branch, this.simulated, issue.forceFail ? 'ERROR' : 'OK');
      
      this.reporter.appendProofLedger({
        issueKey: issue.key,
        branch: fixResult.branch,
        gateStatus: gateResult.status,
        action: gateResult.action,
        message: gateResult.message || gateResult.error
      });

      if (gateResult.passed) {
        this.reporter.logRunEvent(runId, gateResult.message);
        const record = { key: issue.key, branch: fixResult.branch, gateStatus: gateResult.status, message: issue.message };
        results.fixed.push(record);
        this.state.markCompleted(issue.key, { branch: fixResult.branch, gateStatus: gateResult.status });
        fixedCount++;
      } else {
        this.reporter.logRunEvent(runId, gateResult.message || `Gate failed for ${issue.key}`);
        results.skipped.push({ key: issue.key, reason: `Gate failed: ${gateResult.status}` });
        this.state.markSkipped(issue.key, `Gate failed: ${gateResult.status}`);
      }
    }

    this.reporter.generateMorningReport(results);
    this.reporter.logRunEvent(runId, `Cycle complete. Fixed: ${results.fixed.length}, Skipped: ${results.skipped.length}, Needs Human: ${results.needsHuman.length}`);
    return results;
  }
}
