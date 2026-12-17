import { loadConfig } from './config.js';
import { SonarClient } from './sonar.js';
import { Scout } from './scout.js';
import { Fixer } from './fixer.js';
import { Gatekeeper } from './gatekeeper.js';
import { Reporter } from './reporter.js';
import { StateManager } from './state.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function formatDuration(ms) {
  if (ms >= 60000) return `${Math.round(ms / 60000)}min`;
  return `${Math.max(0, Math.round(ms / 1000))}s`;
}

/**
 * Crew orchestrator: Scout -> Fixer (Tirion) -> Gatekeeper (Sonar) -> Reporter.
 * Omega agent specs in omega/ describe the same four roles for the Omega
 * runtime; this class is the deterministic spine they coordinate through.
 * State is checkpointed after every issue, so a killed run resumes exactly
 * where it stopped and never redoes finished work.
 */
export class Crew {
  constructor(options = {}) {
    this.config = { ...loadConfig(), ...(options.config || {}) };
    this.sonar = options.sonar || new SonarClient(this.config);
    this.scout = new Scout();
    this.fixer = options.fixer || new Fixer(this.config);
    this.gatekeeper = options.gatekeeper || new Gatekeeper(this.config, this.sonar);
    this.reporter = new Reporter(options.runsDir || this.config.RUNS_DIR);
    this.state = new StateManager(options.stateFile || this.config.STATE_FILE);
    this.simulated = options.simulated || false;
    this.fixtureIssues = options.fixtureIssues || null;
    this.stepDelayMs = options.stepDelayMs ?? this.config.STEP_DELAY_MS ?? 0;
    this.stopRequested = false;
  }

  requestStop() {
    this.stopRequested = true;
  }

  async runCycle(runId = 'night-crew-run') {
    const startedAt = new Date().toISOString();
    const mode = this.simulated ? 'simulated-demo' : 'live';
    this.reporter.logRunEvent(runId, `Starting Tech-Debt Night Crew cycle (${mode})`);
    const resumed = this.state.load().inProgressKey;
    if (resumed) {
      this.reporter.logRunEvent(runId, `Resume check: ${resumed} was in progress when the last run stopped; finished work will not be redone`);
    }

    let issues = [];
    if (this.simulated && this.fixtureIssues) {
      issues = this.fixtureIssues;
    } else {
      try {
        issues = await this.sonar.searchOpenIssues();
      } catch (err) {
        this.reporter.logRunEvent(runId, `Failed to fetch SonarQube issues: ${err.message}`);
        const empty = { fixed: [], skipped: [], needsHuman: [] };
        this.reporter.generateMorningReport(empty, { runId, mode, startedAt, finishedAt: new Date().toISOString() });
        return empty;
      }
    }

    const rankedQueue = this.scout.rankIssues(issues);
    this.reporter.logRunEvent(runId, `Scout ranked ${rankedQueue.length} issues (security hotspots excluded)`);
    const maxFixes = this.config.MAX_FIXES || 5;
    let fixedCount = 0;
    const results = { fixed: [], skipped: [], needsHuman: [] };

    for (const issue of rankedQueue) {
      if (this.stopRequested) {
        this.reporter.logRunEvent(runId, 'Stop requested; checkpoint saved, remaining queue deferred to next run');
        break;
      }
      if (this.state.isDone(issue.key)) {
        this.reporter.logRunEvent(runId, `Skipping already processed issue ${issue.key} (state resume check, no-redo)`);
        continue;
      }
      if (fixedCount >= maxFixes) {
        // Deferred, NOT marked done: it stays first in line tomorrow night.
        this.reporter.logRunEvent(runId, `Max fixes limit (${maxFixes}) reached; ${issue.key} deferred, not dropped`);
        results.skipped.push({ key: issue.key, reason: 'Deferred: max fixes limit reached, stays queued for next run' });
        continue;
      }

      this.state.setInProgress(issue.key);
      this.reporter.logRunEvent(runId, `Processing issue ${issue.key} [severity: ${issue.severity}, score: ${issue.score?.toFixed(2)}]`);

      const fixResult = await this.fixer.fixIssue(issue, this.simulated);
      if (!fixResult.success) {
        this.reporter.logRunEvent(runId, `Fixer failed for ${issue.key}: ${fixResult.error}`);
        results.needsHuman.push({ key: issue.key, reason: fixResult.error || 'Fixer failed' });
        this.state.markSkipped(issue.key, 'Fixer failed');
        this.reporter.appendProofLedger({
          runId, mode, issueKey: issue.key, branch: fixResult.branch,
          gateStatus: 'ERROR', action: 'fixer_failed', message: fixResult.error
        });
      } else {
        const gateResult = await this.gatekeeper.evaluateAndMerge(
          issue, fixResult.branch, this.simulated, issue.forceFail ? 'ERROR' : 'OK'
        );
        this.reporter.appendProofLedger({
          runId, mode, issueKey: issue.key, branch: fixResult.branch,
          gateStatus: gateResult.status, action: gateResult.action,
          message: gateResult.message || gateResult.error
        });
        this.reporter.logRunEvent(runId, gateResult.message || `Gate ${gateResult.status} for ${issue.key}`);
        if (gateResult.passed) {
          results.fixed.push({ key: issue.key, branch: fixResult.branch, gateStatus: gateResult.status, message: issue.message });
          this.state.markCompleted(issue.key, { branch: fixResult.branch, gateStatus: gateResult.status });
          fixedCount++;
        } else {
          results.skipped.push({ key: issue.key, reason: gateResult.message || `Gate failed: ${gateResult.status}` });
          this.state.markSkipped(issue.key, `Gate failed: ${gateResult.status}`);
        }
      }

      if (this.stepDelayMs > 0) await sleep(this.stepDelayMs);
    }

    results.refused = results.skipped;
    this.reporter.generateMorningReport(results, {
      runId, mode, startedAt, finishedAt: new Date().toISOString()
    });
    this.reporter.logRunEvent(runId, `Cycle complete. Fixed: ${results.fixed.length}, Refused: ${results.skipped.length}, Needs Human: ${results.needsHuman.length}`);
    return results;
  }

  /**
   * Unattended loop for the 6h+ night run: cycle, heartbeat, sleep
   * POLL_MINUTES, repeat until MAX_RUNTIME_MINUTES. Model calls only happen
   * when the Scout finds fresh issues, so an empty queue costs no quota.
   */
  async runLoop(runId = 'night-crew-loop', options = {}) {
    const maxRuntimeMs = (options.maxRuntimeMinutes ?? this.config.MAX_RUNTIME_MINUTES ?? 360) * 60_000;
    const pollMs = options.pollMs ?? (this.config.POLL_MINUTES || 30) * 60_000;
    const deadline = Date.now() + maxRuntimeMs;
    let cycle = 0;
    this.reporter.logRunEvent(runId, `Unattended loop started: max runtime ${formatDuration(maxRuntimeMs)}, poll every ${formatDuration(pollMs)}`);
    while (!this.stopRequested && Date.now() < deadline) {
      cycle++;
      await this.runCycle(`${runId}-cycle-${cycle}`);
      const remainingMs = deadline - Date.now();
      this.reporter.logRunEvent(runId, `Heartbeat: cycle ${cycle} done, ${formatDuration(Math.max(0, remainingMs))} left in unattended window`);
      if (remainingMs <= 0 || this.stopRequested) break;
      await sleep(Math.min(pollMs, remainingMs));
    }
    this.reporter.logRunEvent(runId, `Unattended loop finished after ${cycle} cycle(s)${this.stopRequested ? ' (stop requested, checkpoint saved)' : ''}`);
    return { cycles: cycle };
  }
}
