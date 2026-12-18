import { execFileSync } from 'node:child_process';
import process from 'node:process';
import { loadConfig } from './config.js';
import { SonarClient } from './sonar.js';

const GIT = '/usr/bin/git';
const SAFE_PATH = '/home/nishi/.local/bin:/usr/local/bin:/usr/bin:/bin';

function git(args, cwd) {
  return execFileSync(GIT, args, {
    encoding: 'utf8',
    stdio: 'inherit',
    cwd: cwd || process.cwd(),
    env: { PATH: SAFE_PATH, HOME: process.env.HOME || '/home/nishi' }
  });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * Gatekeeper: polls the SonarQube quality gate and merges ONLY on an
 * explicit OK. ERROR / WARN / NONE / timeout / missing token all mean
 * REFUSED: main is left untouched and the fix branch is kept for a human
 * to inspect (never silently deleted, never merged).
 */
export class Gatekeeper {
  constructor(config = loadConfig(), sonar = null) {
    this.config = config;
    this.sonar = sonar || new SonarClient(this.config);
    this.repoDir = config.REPO_DIR || process.cwd();
  }

  async pollGate(issue) {
    const attempts = Math.max(1, this.config.GATE_POLL_ATTEMPTS || 1);
    const delayMs = Math.max(0, (this.config.GATE_POLL_SECONDS ?? 20) * 1000);
    let last = { status: 'ERROR', error: 'gate never polled' };
    for (let attempt = 1; attempt <= attempts; attempt++) {
      last = await this.sonar.getQualityGateStatus(
        this.config.SONAR_PROJECT,
        issue.pullRequest || null
      );
      if (last.status === 'OK') return last;
      // A missing token will not fix itself by waiting.
      if (last.error && last.error.includes('SONAR_TOKEN')) return last;
      if (attempt < attempts && delayMs > 0) await sleep(delayMs);
    }
    return last;
  }

  async evaluateAndMerge(issue, branch, simulated = false, forceStatus = null) {
    if (this.config.DRY_RUN || simulated) {
      const status = forceStatus || (issue.forceFail ? 'ERROR' : 'OK');
      if (status === 'OK') {
        return {
          passed: true,
          status: 'OK',
          action: 'merged',
          message: `Gate PASSED for ${issue.key}. Simulated merge of ${branch} to main.`
        };
      }
      return {
        passed: false,
        status,
        action: 'refused',
        message: `Gate FAILED (${status}) for ${issue.key}. Merge REFUSED; ${branch} kept for human review, main untouched.`
      };
    }

    const gate = await this.pollGate(issue);

    if (gate.status !== 'OK') {
      try {
        git(['checkout', 'main'], this.repoDir);
      } catch {
        // stay where we are; main was never modified
      }
      return {
        passed: false,
        status: gate.status,
        action: 'refused',
        message: `Gate ${gate.status} for ${issue.key}${gate.error ? ` (${gate.error})` : ''}. Merge REFUSED; ${branch} kept for human review, main untouched. NEVER merged without a pass.`
      };
    }

    try {
      git(['checkout', 'main'], this.repoDir);
      git(['merge', '--no-ff', branch, '-m', `Merge ${branch} after SonarQube gate pass`], this.repoDir);
      return {
        passed: true,
        status: 'OK',
        action: 'merged',
        message: `Gate PASSED. Merged ${branch} to main.`
      };
    } catch (mergeErr) {
      try {
        git(['merge', '--abort'], this.repoDir);
      } catch {
        // no merge in progress
      }
      return {
        passed: false,
        status: 'OK',
        action: 'merge_failed',
        error: mergeErr.message,
        message: `Gate passed but merge of ${branch} failed; aborted, main untouched.`
      };
    }
  }
}
