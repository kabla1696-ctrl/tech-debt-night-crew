import { loadConfig } from './config.js';
import { SonarClient } from './sonar.js';
import { Scout } from './scout.js';
import { Fixer } from './fixer.js';
import { Gatekeeper } from './gatekeeper.js';
import { Reporter } from './reporter.js';
import { StateManager } from './state.js';
import { OmegaCrewRunner } from './omega-crew.js';

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function formatDuration(ms) {
  if (ms >= 60000) return `${Math.round(ms / 60000)}min`;
  return `${Math.max(0, Math.round(ms / 1000))}s`;
}

/**
 * Crew orchestrator: Scout -> Fixer (Tirion) -> Gatekeeper (Sonar) -> Reporter.
 * The cycle runs as a real Omega workflow (src/omega-crew.js, agents built
 * from the specs in omega/); the tools wrap the deterministic modules, so
 * the fail-closed gate and checkpoint/no-redo state behave exactly as
 * before. State is checkpointed after every issue, so a killed run resumes
 * exactly where it stopped and never redoes finished work.
 */
export class Crew {
  constructor(options = {}) {
    this.config = { ...loadConfig(), ...(options.config || {}) };
    if (options.repoDir) {
      this.config.REPO_DIR = options.repoDir;
    }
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
    this.omega = options.omegaRunner || new OmegaCrewRunner(this.config);
    this.lastOmegaRun = null;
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
    const ctx = {
      runId,
      mode,
      startedAt,
      simulated: this.simulated,
      fixtureIssues: this.fixtureIssues,
      config: this.config,
      sonar: this.sonar,
      scout: this.scout,
      fixer: this.fixer,
      gatekeeper: this.gatekeeper,
      reporter: this.reporter,
      state: this.state,
      stepDelayMs: this.stepDelayMs,
      shouldStop: () => this.stopRequested,
      results: { fixed: [], skipped: [], needsHuman: [] },
      fixedCount: 0,
      stopLogged: false,
      fetchError: null
    };
    const { results, omega } = await this.omega.runCycle(ctx);
    this.lastOmegaRun = omega;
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
